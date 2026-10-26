// Prueba de punta a punta de avisos y correo diario.
// Requiere Supabase local + CPNU/Resend falsos (npm run cpnu:falso) + app con
// CPNU_BASE_URL, RESEND_API_URL, RESEND_API_KEY=re_… y variables ROBOT_* de prueba.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const BASE = process.argv[2] ?? "http://localhost:3000";
const CPNU = "http://127.0.0.1:4448";
const RESEND = "http://127.0.0.1:4449";
const CAPTURAS = process.env.CAPTURAS ?? os.tmpdir();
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
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
const t = Date.now().toString(36);
let fallas = 0;
const esperar = (cond, msg) => {
  console.log(cond ? "  ok " : "  FALLÓ", msg);
  if (!cond) fallas++;
};

async function crearAbogado(etiqueta, recibirCorreos, radicado, alias) {
  const email = `${etiqueta}.${t}@prueba.co`;
  const u = await (
    await fetch(`${SB}/auth/v1/admin/users`, {
      method: "POST",
      headers: H,
      body: JSON.stringify({ email, password: "ClaveSegura123", email_confirm: true, user_metadata: { nombre: `${etiqueta} Prueba`, bufete: `Bufete ${etiqueta} ${t}` } }),
    })
  ).json();
  const [pf] = await rest(`usuarios?id=eq.${u.id}&select=organizacion_id`);
  await rest(`usuarios?id=eq.${u.id}`, { method: "PATCH", body: JSON.stringify({ recibir_correos: recibirCorreos }) });
  const [p] = await rest("procesos", {
    method: "POST",
    body: JSON.stringify({ organizacion_id: pf.organizacion_id, radicado, alias, responsable_id: u.id }),
  });
  return { id: u.id, email, org: pf.organizacion_id, proceso: p.id };
}
async function correrRobot() {
  await rest("robot_ejecuciones?id=gt.0", { method: "DELETE" });
  await fetch(`${BASE}/api/cron/robot`, { headers: { authorization: `Bearer ${env.CRON_SECRET}` } });
  for (let i = 0; i < 90; i++) {
    await dormir(1000);
    const [c] = await rest("robot_ejecuciones?nota=eq.dia_cerrado&select=fin");
    if (c?.fin) return true;
  }
  return false;
}
// Solo los correos DIARIOS de esta prueba (el resumen semanal puede estar forzado en el servidor de pruebas)
const correos = async () =>
  ((await (await fetch(`${RESEND}/__correos`)).json()) ?? []).filter(
    (c) => !c.subject.startsWith("Walaw ·") && c.to.some((d) => d.endsWith(`.${t}@prueba.co`))
  );

await fetch(`${RESEND}/__correos`, { method: "DELETE" });
// Otros procesos de corridas anteriores no deben estorbar: el robot solo debe tocar estos
await rest("procesos?radicado=like.110013103002202600*", { method: "PATCH", body: JSON.stringify({ archivado: true }) });

const ana = await crearAbogado("ana", true, "11001310300220260001500", "Ejecutivo Ana");
const beto = await crearAbogado("beto", false, "11001310300220260001600", "Proceso de Beto");

// Día 1: primera consulta → sin avisos, sin correos
esperar(await correrRobot(), "día 1: el robot termina");
esperar((await correos()).length === 0, "día 1: carga inicial no envía correos");

// El juzgado publica actuaciones nuevas en los dos procesos
const hoy = new Date().toISOString().slice(0, 10);
for (const r of ["11001310300220260001500", "11001310300220260001600"]) {
  await fetch(`${CPNU}/__agregar?radicado=${r}&actuacion=Auto%20Admite%20Demanda&anotacion=se%20admite%20${t}&fecha=${hoy}`, { method: "POST" });
}
await fetch(`${CPNU}/__agregar?radicado=11001310300220260001500&actuacion=Fijacion%20Estado&anotacion=estado%20${t}&fecha=${hoy}`, { method: "POST" });

// Día 2 (simulado): el robot vuelve a consultar
await rest(`procesos?id=in.(${ana.proceso},${beto.proceso})`, {
  method: "PATCH",
  body: JSON.stringify({ ultima_consulta: new Date(Date.now() - 86_400_000 * 1.5).toISOString() }),
});
esperar(await correrRobot(), "día 2: el robot termina");

const avisosAna = await rest(`notificaciones?usuario_id=eq.${ana.id}&select=enviada_email,leida`);
esperar(avisosAna.length === 2 && avisosAna.every((a) => a.enviada_email), "Ana tiene 2 avisos marcados como enviados por correo");
const lista = await correos();
const paraAna = lista.filter((c) => c.to.includes(ana.email));
esperar(lista.length === 1 && paraAna.length === 1, "sale UN solo correo (para Ana), no uno por actuación");
esperar(!lista.some((c) => c.to.includes(beto.email)), "Beto desactivó el correo: no recibe nada");
esperar(/2 actuaciones nuevas en Ejecutivo Ana/.test(paraAna[0]?.subject ?? ""), `asunto claro: "${paraAna[0]?.subject}"`);
esperar(paraAna[0]?.html.includes(`/app/procesos/${ana.proceso}`) && paraAna[0]?.html.includes("Auto Admite Demanda"), "el correo trae la actuación y el enlace al proceso");
esperar(paraAna[0]?.text?.includes("Fijacion Estado"), "versión en texto plano para clientes de correo simples");
fs.writeFileSync(path.join(CAPTURAS, "correo-diario.html"), paraAna[0]?.html ?? "");

// Volver a cerrar el día no reenvía
await rest(`procesos?id=in.(${ana.proceso},${beto.proceso})`, { method: "PATCH", body: JSON.stringify({ ultima_consulta: new Date(Date.now() - 86_400_000 * 1.5).toISOString() }) });
await correrRobot();
esperar((await correos()).length === 1, "un aviso ya enviado no se vuelve a enviar");

// Bandeja en la app
const nav = await chromium.launch();
const p = await (await nav.newContext({ viewport: { width: 390, height: 844 } })).newPage();
await p.goto(`${BASE}/ingresar`);
await p.fill("#email", ana.email);
await p.fill("#password", "ClaveSegura123");
await p.click("button[type=submit]");
await p.waitForURL(/\/app$/);
esperar(await p.getByLabel("2 sin leer").isVisible(), "el menú muestra que hay avisos sin leer");
await p.goto(`${BASE}/app/notificaciones`);
esperar(await p.getByText("Hoy", { exact: true }).isVisible(), "los avisos se agrupan por día");
esperar((await p.getByLabel("Sin leer", { exact: true }).count()) === 2, "2 avisos sin leer resaltados");
await p.screenshot({ path: path.join(CAPTURAS, "avisos.png") });
await p.getByRole("button", { name: "Marcar todas como leídas" }).click();
await p.waitForTimeout(1000);
esperar((await p.getByLabel("Sin leer", { exact: true }).count()) === 0, "marcar todas como leídas");
await p.goto(`${BASE}/app/notificaciones?ver=sin-leer`);
esperar(await p.getByText("No tienes avisos sin leer.").isVisible(), "filtro 'Sin leer' vacío");

// Correo del navegador: vista previa del correo
const vista = await (await nav.newContext({ viewport: { width: 600, height: 900 } })).newPage();
await vista.setContent(paraAna[0]?.html ?? "");
await vista.screenshot({ path: path.join(CAPTURAS, "correo-diario.png"), fullPage: true });
await nav.close();

for (const u of [ana, beto]) {
  await fetch(`${SB}/auth/v1/admin/users/${u.id}`, { method: "DELETE", headers: H });
  await rest(`organizaciones?id=eq.${u.org}`, { method: "DELETE" });
}
if (fallas) {
  console.log(`\n${fallas} prueba(s) fallaron`);
  process.exit(1);
}
console.log("\nTODAS LAS PRUEBAS DE AVISOS Y CORREO PASARON");
