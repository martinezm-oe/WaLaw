// Prueba de "Tu semana" (resumen semanal dentro de la app).
// Requiere Supabase local + app corriendo (npm run build && npm start).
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
const crearAuth = async (email, meta) =>
  (await (await fetch(`${SB}/auth/v1/admin/users`, { method: "POST", headers: H, body: JSON.stringify({ email, password: "ClaveSegura123", email_confirm: true, user_metadata: meta }) })).json());

const t = Date.now().toString(36);
const ana = await crearAuth(`ana.semana.${t}@prueba.co`, { nombre: "Ana Semana", bufete: `Bufete Semana ${t}` });
const [{ organizacion_id: org }] = await rest(`usuarios?id=eq.${ana.id}&select=organizacion_id`);
const [inv] = await rest("invitaciones", { method: "POST", body: JSON.stringify({ organizacion_id: org, email: `carla.semana.${t}@prueba.co` }) });
const carla = await crearAuth(`carla.semana.${t}@prueba.co`, { nombre: "Carla Semana", invitacion: inv.token });

const hoy = new Date().toISOString().slice(0, 10);
const hace60 = new Date(Date.now() - 60 * 86_400_000).toISOString().slice(0, 10);
const base = { organizacion_id: org, estado_consulta: "ok", ultima_consulta: new Date().toISOString() };
const [pCarla, pAna] = await rest("procesos", {
  method: "POST",
  body: JSON.stringify([
    { ...base, radicado: "11001310300420260000100", alias: "Ejecutivo de Carla", responsable_id: carla.id, fecha_ultima_actuacion: hoy },
    { ...base, radicado: "11001310300420260000200", alias: "Verbal de Ana", responsable_id: ana.id, fecha_ultima_actuacion: hoy },
    { ...base, radicado: "11001310300420260000300", alias: "Proceso Dormido", responsable_id: ana.id, fecha_ultima_actuacion: hace60 },
    { ...base, radicado: "11001310300420260000400", alias: "Proceso Caído", responsable_id: null, estado_consulta: "error", fecha_ultima_actuacion: hace60 },
  ]),
});
// Esta semana: 2 actuaciones nuevas en el de Carla y 1 en el de Ana; una vieja (hace 10 días) no cuenta
const act = (proceso_id, i, creada_en = new Date().toISOString()) => ({
  organizacion_id: org, proceso_id, fecha: hoy, actuacion: `Actuación ${i}`, hash: `sem-${t}-${i}`, es_nueva: true, creada_en,
});
await rest("actuaciones", {
  method: "POST",
  body: JSON.stringify([act(pCarla.id, 1), act(pCarla.id, 2), act(pAna.id, 3), act(pAna.id, 4, new Date(Date.now() - 10 * 86_400_000).toISOString())]),
});
// Consultas: 4 con datos y 1 falló en la semana; 6 hace 10 días (no cuentan)
const log = (n, resultado, creada_en = new Date().toISOString()) =>
  Array.from({ length: n }, () => ({ organizacion_id: org, fuente: "cpnu", resultado, duracion_ms: 1500, creada_en }));
await rest("consultas_log", {
  method: "POST",
  body: JSON.stringify([...log(4, "ok"), ...log(1, "error"), ...log(6, "ok", new Date(Date.now() - 10 * 86_400_000).toISOString())]),
});

const nav = await chromium.launch();
async function entrar(email, ancho = 1280) {
  const p = await (await nav.newContext({ viewport: { width: ancho, height: 900 } })).newPage();
  await p.goto(`${BASE}/ingresar`);
  await p.fill("#email", email);
  await p.fill("#password", "ClaveSegura123");
  await p.click("button[type=submit]");
  await p.waitForURL(/\/app$/);
  // La primera vez aparece el recorrido de bienvenida (e2e/bienvenida.mjs lo prueba): se cierra para seguir
  if (await p.getByRole("dialog", { name: "Te damos la bienvenida a Walaw" }).waitFor({ timeout: 3000 }).then(() => true, () => false)) {
    await p.keyboard.press("Escape");
  }
  return p;
}
const cifra = async (p, etiqueta) => (await p.getByText(etiqueta, { exact: true }).locator("xpath=following-sibling::p[1]").textContent())?.trim();

// Carla (abogada)
const pc = await entrar(carla.email);
esperar(await visible(pc.getByRole("link", { name: /Tu semana: 3 cambios en el bufete/ })), "en Inicio aparece el acceso a 'Tu semana' con los cambios de los últimos 7 días");
await pc.getByRole("link", { name: /Tu semana:/ }).click();
await pc.waitForURL(/\/app\/semana$/);
esperar(await visible(pc.getByRole("heading", { name: "Tu semana" })), "abre la página Tu semana");
esperar((await cifra(pc, "Cambios que recibiste")) === "2", "Carla recibió 2 cambios (los de sus procesos)");
esperar(await visible(pc.getByText("En 1 proceso tuyo")), "en 1 proceso suyo");
esperar((await cifra(pc, "Cambios en el bufete")) === "3", "3 cambios en todo el bufete (sin contar los de hace 10 días)");
esperar((await cifra(pc, "Consultas realizadas")) === "5", "5 consultas en la semana");
esperar((await cifra(pc, "Tiempo que ganaste")) === "12 min", "tiempo ganado: 4 consultas con datos × 3 min = 12 min");
const fila = pc.getByRole("link", { name: /Ejecutivo de Carla/ });
esperar(await visible(fila) && (await fila.textContent()).includes("2 actuaciones"), "lista su proceso con movimiento y cuántas actuaciones");
esperar(!(await pc.getByText("Verbal de Ana").isVisible()), "no le lista procesos de otros como suyos");
esperar(!(await pc.getByText("Resumen del bufete").isVisible()), "una abogada no ve el resumen del bufete");

// Ana (admin)
const pa = await entrar(ana.email);
await pa.goto(`${BASE}/app/semana`);
esperar((await cifra(pa, "Cambios que recibiste")) === "1", "Ana recibió 1 cambio");
esperar(await visible(pa.getByText("Resumen del bufete")), "el admin ve el resumen del bufete");
const valor = async (texto) => (await pa.getByText(texto, { exact: true }).locator("xpath=following-sibling::strong[1]").textContent())?.trim();
esperar((await valor("Sin movimiento hace más de 30 días")) === "2", "2 procesos sin movimiento hace más de 30 días");
esperar((await valor("No consultados en la última revisión")) === "1", "1 no consultado");
esperar((await valor("Sin responsable asignado")) === "1", "1 sin responsable");
esperar(await visible(pa.getByText("Movimiento por abogado")) && (await pa.getByText("Carla Semana").isVisible()), "movimiento por abogado");
esperar(await visible(pa.getByRole("link", { name: "Proceso Dormido" })), "los que llevan más tiempo quietos, con enlace");
const dormido = (await pa.getByRole("link", { name: /Proceso Dormido/ }).textContent()) ?? "";
esperar(dormido.includes("11001-31-03-004-2026-00003-00") && /Última actuación hace 2 meses/.test(dormido), `quietos: radicado y hace cuánto (${dormido})`);
const filaAna = (await pa.getByRole("link", { name: /Verbal de Ana/ }).textContent()) ?? "";
esperar(filaAna.includes("11001-31-03-004-2026-00002-00"), "con movimiento: radicado debajo del nombre");
await pa.getByRole("link", { name: /Sin responsable asignado/ }).click();
await pa.waitForURL(/responsable=sin/);
esperar(await visible(pa.getByText("Proceso Caído").filter({ visible: true }).first()), "'Sin responsable' lleva a la lista filtrada");

// Celular
const pm = await entrar(ana.email, 390);
await pm.goto(`${BASE}/app/semana`);
esperar(await pm.evaluate(() => document.documentElement.scrollWidth <= 390), "sin desplazamiento horizontal en celular (390 px)");

await nav.close();
for (const u of [ana, carla]) await fetch(`${SB}/auth/v1/admin/users/${u.id}`, { method: "DELETE", headers: H });
await rest(`organizaciones?id=eq.${org}`, { method: "DELETE" });

if (fallas) {
  console.log(`\n${fallas} prueba(s) fallaron`);
  process.exit(1);
}
console.log("\nTODAS LAS PRUEBAS DE TU SEMANA PASARON");
