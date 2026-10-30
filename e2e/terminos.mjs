// Prueba: el Inicio muestra los términos publicados por los despachos que aún no vencen.
// Requiere Supabase local + app corriendo (ver scripts/probar-todo.sh).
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
const dia = (n) => new Date(Date.now() + n * 86_400_000).toLocaleDateString("en-CA", { timeZone: "America/Bogota" });

const t = Date.now().toString(36);
const email = `terminos.${t}@prueba.co`;
const u = await (
  await fetch(`${SB}/auth/v1/admin/users`, {
    method: "POST",
    headers: H,
    body: JSON.stringify({ email, password: "ClaveSegura123", email_confirm: true, user_metadata: { nombre: "Tomás Términos", bufete: `Bufete Términos ${t}` } }),
  })
).json();
const [pf] = await rest(`usuarios?id=eq.${u.id}&select=organizacion_id`);
const org = pf.organizacion_id;
const [activo, archivado] = await rest("procesos", {
  method: "POST",
  body: JSON.stringify([
    { organizacion_id: org, radicado: "11001310300120200012300", alias: "Ejecutivo con traslado", estado_consulta: "ok", archivado: false },
    { organizacion_id: org, radicado: "05001310300820190045000", alias: "Proceso archivado", estado_consulta: "ok", archivado: true },
  ]),
});
const act = (proceso, actuacion, inicio, fin, n) => ({
  organizacion_id: org,
  proceso_id: proceso,
  fecha: dia(-3),
  actuacion,
  fecha_inicio_termino: inicio,
  fecha_fin_termino: fin,
  hash: `termino-${t}-${n}`,
});
await rest("actuaciones", {
  method: "POST",
  headers: { Prefer: "return=minimal" },
  body: JSON.stringify([
    act(activo.id, "Traslado recurso de reposición", dia(-1), dia(2), 1),
    act(activo.id, "Traslado ya vencido", dia(-6), dia(-1), 2),
    act(activo.id, "Fijación en estado", dia(0), dia(0), 3),
    act(archivado.id, "Término de proceso archivado", dia(-1), dia(5), 4),
    act(activo.id, "Traslado de excepciones", dia(-4), dia(1), 5),
  ]),
});

const nav = await chromium.launch();
const p = await (await nav.newContext({ viewport: { width: 390, height: 844 } })).newPage();
await p.goto(`${BASE}/ingresar`);
await p.fill("#email", email);
await p.fill("#password", "ClaveSegura123");
await p.click("button[type=submit]");
await p.waitForURL(/\/app$/);
const tarjeta = p.locator('[data-slot="card"]').filter({ hasText: "Términos publicados" });
await tarjeta.waitFor({ timeout: 15_000 }).catch(() => {});
esperar(await tarjeta.isVisible(), "el Inicio muestra la tarjeta de términos publicados");
esperar(await tarjeta.getByText("Traslado recurso de reposición").isVisible(), "muestra el término que aún no vence");
esperar(await tarjeta.getByText(/· en 2 días/).isVisible(), "con cuántos días faltan");
esperar(await tarjeta.locator("[data-prueba=radicado-termino]").first().innerText() === "11001-31-03-001-2020-00123-00", "con el radicado del proceso");
esperar(!(await tarjeta.getByText("Traslado ya vencido").isVisible()), "no muestra términos ya vencidos");
esperar(!(await tarjeta.getByText("Fijación en estado").isVisible()), "no muestra lo que inicia y termina el mismo día");
esperar(!(await tarjeta.getByText("Término de proceso archivado").isVisible()), "no muestra términos de procesos archivados");
esperar(await tarjeta.getByText("Verifícalos siempre en el expediente").isVisible(), "recuerda verificar en el expediente");

// Agregar al calendario (.ics)
esperar(await tarjeta.getByRole("link", { name: "Agregar a mi calendario" }).isVisible(), "ofrece agregar los términos al calendario");
const ics = await p.request.get(`${BASE}/app/terminos/calendario`);
const textoIcs = (await ics.text()).replace(/\r\n /g, "");
esperar(ics.headers()["content-type"]?.startsWith("text/calendar"), "descarga un archivo de calendario");
esperar((textoIcs.match(/BEGIN:VEVENT/g) ?? []).length === 2, "con los 2 términos que aún no vencen");
esperar(textoIcs.includes("Traslado de excepciones") && textoIcs.includes("Verifícalas en el expediente"), "con el nombre del término y el recordatorio de verificar");
await p.goto(`${BASE}/app/procesos/${activo.id}`);
const enlace = p.getByRole("link", { name: "Agregar al calendario" }).first();
esperar(await enlace.isVisible(), "cada término del detalle tiene 'Agregar al calendario'");
const uno = await p.request.get(BASE + (await enlace.getAttribute("href")));
esperar(((await uno.text()).match(/BEGIN:VEVENT/g) ?? []).length === 1, "y descarga solo ese término");
const anonimo = await (await nav.newContext()).request.get(`${BASE}/app/terminos/calendario`, { maxRedirects: 0 });
esperar(anonimo.status() >= 300 && anonimo.status() < 400, "sin sesión no se puede descargar (redirige a ingresar)");

// El correo de la mañana recuerda los términos que vencen hoy o mañana
const RESEND = "http://127.0.0.1:4449";
await rest("robot_ejecuciones?id=gt.0", { method: "DELETE" });
await fetch(`${BASE}/api/cron/robot`, { headers: { authorization: `Bearer ${env.CRON_SECRET}` } });
for (let i = 0; i < 120; i++) {
  await new Promise((r) => setTimeout(r, 1000));
  const [c] = await rest("robot_ejecuciones?nota=eq.dia_cerrado&select=fin");
  if (c?.fin) break;
}
// (en pruebas también sale el resumen semanal todos los días: se ignora)
const correo = ((await (await fetch(`${RESEND}/__correos`)).json()) ?? [])
  .filter((c) => c.to.includes(email) && !/Resumen semanal|Tu semana/.test(c.subject))
  .at(-1);
esperar(correo?.subject === "Walaw · 1 término vence hoy o mañana", `sale el correo de términos (${correo?.subject})`);
esperar(correo?.html.includes("Traslado de excepciones") && correo?.html.includes("vence mañana"), "con el término que vence mañana");
esperar(!correo?.html.includes("Traslado recurso de reposición"), "sin los que vencen más adelante");
esperar(correo?.html.includes("Verifícalas en el expediente"), "y recuerda verificar en el expediente");

await nav.close();
await fetch(`${SB}/auth/v1/admin/users/${u.id}`, { method: "DELETE", headers: H });
await rest(`organizaciones?id=eq.${org}`, { method: "DELETE" });
if (fallas) {
  console.log(`\n${fallas} prueba(s) fallaron`);
  process.exit(1);
}
console.log("\nTODAS LAS PRUEBAS DE TÉRMINOS PASARON");
