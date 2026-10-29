// Prueba: notificaciones en el celular (Web Push).
// Requiere Supabase local + app con NEXT_PUBLIC_VAPID_PUBLIC_KEY y VAPID_PRIVATE_KEY (llaves de prueba en .env.local).
// No se puede probar la entrega real (necesita los servidores de Google/Apple): eso lo cubren las unitarias.
import fs from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const BASE = process.argv[2] ?? "http://localhost:3000";
const env = Object.fromEntries(
  fs.readFileSync(".env.local", "utf8").split("\n").filter((l) => l.includes("=")).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)])
);
const SB = env.NEXT_PUBLIC_SUPABASE_URL;
const H = { apikey: env.SUPABASE_SERVICE_ROLE_KEY, Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`, "Content-Type": "application/json" };
const rest = async (ruta, init = {}) => {
  const r = await fetch(`${SB}/rest/v1/${ruta}`, { ...init, headers: { ...H, Prefer: "return=representation", ...(init.headers ?? {}) } });
  const t = await r.text();
  if (!r.ok) throw new Error(`${ruta}: ${r.status} ${t}`);
  return t ? JSON.parse(t) : null;
};
let fallas = 0;
const esperar = (cond, msg) => {
  console.log(cond ? "  ok " : "  FALLÓ", msg);
  if (!cond) fallas++;
};
const visible = (loc, timeout = 10_000) => loc.waitFor({ timeout }).then(() => true, () => false);

const t = Date.now().toString(36);
const email = `push.${t}@prueba.co`;
const u = await (
  await fetch(`${SB}/auth/v1/admin/users`, {
    method: "POST",
    headers: H,
    body: JSON.stringify({ email, password: "ClaveSegura123", email_confirm: true, user_metadata: { nombre: "Pablo Push", bufete: `Bufete Push ${t}` } }),
  })
).json();
const [pf] = await rest(`usuarios?id=eq.${u.id}&select=organizacion_id`);
const org = pf.organizacion_id;
await rest(`usuarios?id=eq.${u.id}`, { method: "PATCH", body: JSON.stringify({ bienvenida_vista_en: new Date().toISOString() }) });

// Ajustes ofrece activar las notificaciones en el aparato
const nav = await chromium.launch();
async function ajustes(permisos) {
  const ctx = await nav.newContext({ viewport: { width: 390, height: 844 }, permissions: permisos });
  // Chromium sin pantalla siempre reporta "denied": se simula un navegador que aún no ha decidido (la primera vez)
  if (permisos.length) await ctx.addInitScript(() => Object.defineProperty(Notification, "permission", { get: () => "default" }));
  const p = await ctx.newPage();
  await p.goto(`${BASE}/ingresar`);
  await p.fill("#email", email);
  await p.fill("#password", "ClaveSegura123");
  await p.click("button[type=submit]");
  await p.waitForURL(/\/app$/);
  await p.goto(`${BASE}/app/ajustes`);
  return p;
}
const permitido = await ajustes(["notifications"]);
esperar(await visible(permitido.getByText("Notificaciones en este aparato")), "Ajustes tiene 'Notificaciones en este aparato'");
esperar(await visible(permitido.getByRole("button", { name: "Activar notificaciones" })), "con el botón para activarlas");
esperar((await permitido.evaluate(() => document.documentElement.scrollWidth)) <= 390, "en el celular no se desborda");
const bloqueado = await ajustes([]);
esperar(await visible(bloqueado.getByText("Bloqueaste las notificaciones para Walaw")), "si el navegador las bloqueó, explica cómo desbloquearlas");
await nav.close();

// Un aviso nuevo + un aparato registrado (dirección que no responde): al cerrar el día, el aviso queda notificado
const [proc] = await rest("procesos", {
  method: "POST",
  body: JSON.stringify({ organizacion_id: org, radicado: "11001310300120200012300", alias: "Ejecutivo push", estado_consulta: "ok", responsable_id: u.id }),
});
const [act] = await rest("actuaciones", {
  method: "POST",
  body: JSON.stringify({ organizacion_id: org, proceso_id: proc.id, fecha: "2026-10-28", actuacion: "Auto admite", hash: `push-${t}`, es_nueva: true }),
});
const [aviso] = await rest("notificaciones", {
  method: "POST",
  body: JSON.stringify({ organizacion_id: org, usuario_id: u.id, proceso_id: proc.id, actuacion_id: act.id }),
});
await rest("suscripciones_push", {
  method: "POST",
  body: JSON.stringify({ organizacion_id: org, usuario_id: u.id, endpoint: `https://push.invalid/${t}`, p256dh: "B".repeat(87), auth: "a".repeat(22) }),
});
await rest("robot_ejecuciones?id=gt.0", { method: "DELETE" });
await fetch(`${BASE}/api/cron/robot`, { headers: { authorization: `Bearer ${env.CRON_SECRET}` } });
let cerrado = false;
for (let i = 0; i < 120 && !cerrado; i++) {
  await new Promise((r) => setTimeout(r, 1000));
  const [c] = await rest("robot_ejecuciones?nota=eq.dia_cerrado&select=fin");
  cerrado = Boolean(c?.fin);
}
esperar(cerrado, "el robot cierra el día");
const [despues] = await rest(`notificaciones?id=eq.${aviso.id}&select=enviada_push`);
esperar(despues.enviada_push === true, "el aviso queda marcado como notificado (no se repite en la tarde)");
const subs = await rest(`suscripciones_push?usuario_id=eq.${u.id}&select=id`);
esperar(subs.length === 1, "un aparato que no respondió no se borra (solo los que dicen 'ya no existo')");

await fetch(`${SB}/auth/v1/admin/users/${u.id}`, { method: "DELETE", headers: H });
await rest(`organizaciones?id=eq.${org}`, { method: "DELETE" });
if (fallas) {
  console.log(`\n${fallas} prueba(s) fallaron`);
  process.exit(1);
}
console.log("\nTODAS LAS PRUEBAS DE NOTIFICACIONES EN EL CELULAR PASARON");
