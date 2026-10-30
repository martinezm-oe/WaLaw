// Prueba del monitor de consultas (Consultas): solo el admin lo ve, con datos de su bufete.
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
const orgDe = async (id) => (await rest(`usuarios?id=eq.${id}&select=organizacion_id`))[0].organizacion_id;

const t = Date.now().toString(36);
const admin = await crearAuth(`monitor.${t}@prueba.co`, { nombre: "Admin Monitor", bufete: `Bufete Monitor ${t}` });
const org = await orgDe(admin.id);
const [inv] = await rest("invitaciones", { method: "POST", body: JSON.stringify({ organizacion_id: org, email: `abogado.${t}@prueba.co` }) });
const abogado = await crearAuth(`abogado.${t}@prueba.co`, { nombre: "Abogado Monitor", invitacion: inv.token });
const otro = await crearAuth(`otro.${t}@prueba.co`, { nombre: "Otro", bufete: `Otro Bufete ${t}` });
const orgOtro = await orgDe(otro.id);

// Hoy: uno consultado bien, uno que falló y uno que aún no se consulta
const ahora = Date.now();
const hace = (h) => new Date(ahora - h * 3600_000).toISOString();
const inicioHoy = new Date(`${new Date().toLocaleDateString("en-CA", { timeZone: "America/Bogota" })}T00:00:00-05:00`).getTime();
const hoyTemprano = new Date(Math.max(inicioHoy + 60_000, ahora - 60_000)).toISOString();
await rest("procesos", {
  method: "POST",
  body: JSON.stringify([
    { organizacion_id: org, radicado: "11001310300220260000100", estado_consulta: "ok", ultima_consulta: hoyTemprano, error_consulta: null },
    { organizacion_id: org, radicado: "11001310300220260000200", estado_consulta: "error", ultima_consulta: hoyTemprano, error_consulta: "503" },
    { organizacion_id: org, radicado: "11001310300220260000300", estado_consulta: "ok", ultima_consulta: new Date(inicioHoy - 3600_000).toISOString(), error_consulta: null },
    // Consultado hoy, pero la fuente no lo encuentra: cuenta como consultado (no como "sin consultar")
    { organizacion_id: org, radicado: "11001310300220260000400", estado_consulta: "no_encontrado", ultima_consulta: hoyTemprano, error_consulta: null },
  ]),
});
// Bitácora: hoy 3 con datos + 1 falló; hace 2 días 2 con datos + 1 no encontrada; hace 40 días (fuera del periodo) 10
const log = (n, resultado, creada_en, organizacion_id = org) =>
  Array.from({ length: n }, () => ({ organizacion_id, proceso_id: null, fuente: "cpnu", resultado, duracion_ms: 2000, creada_en }));
await rest("consultas_log", {
  method: "POST",
  body: JSON.stringify([
    ...log(3, "ok", hoyTemprano),
    ...log(1, "error", hoyTemprano),
    ...log(2, "ok", hace(48)),
    ...log(1, "no_encontrado", hace(48)),
    ...log(10, "ok", hace(40 * 24)),
    ...log(50, "ok", hoyTemprano, orgOtro), // otro bufete: no debe contarse
  ]),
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

// El abogado no lo ve
const pb = await entrar(abogado.email);
esperar(!(await pb.getByRole("link", { name: "Consultas", exact: true }).isVisible()), "un abogado no ve Consultas en el menú");
esperar(!(await pb.getByRole("link", { name: "Monitor de consultas" }).isVisible()), "ni el botón en Inicio");
esperar((await pb.goto(`${BASE}/app/consultas`)).status() === 404, "si un abogado abre /app/consultas, no existe (404)");

// El admin sí
const p = await entrar(admin.email);
await p.getByRole("link", { name: "Consultas", exact: true }).click();
await p.waitForURL(/\/app\/consultas$/);
esperar(await visible(p.getByRole("heading", { name: "Consultas", exact: true })), "el admin entra a Consultas desde el menú");
const cifra = async (etiqueta) => (await p.getByText(etiqueta, { exact: true }).locator("xpath=following-sibling::p[1]").textContent())?.trim();
esperar((await cifra("Consultados hoy")) === "2", "revisión de hoy: 2 consultados (incluye el que la fuente no encuentra)");
esperar((await p.locator("[data-prueba=no-encontrados-hoy]").textContent())?.trim() === "1 no aparece en la fuente", "aclara cuántos no aparecen en la fuente");
esperar((await cifra("No consultados")) === "1", "1 no consultado (la fuente falló)");
esperar((await cifra("Sin consultar todavía hoy")) === "1", "1 sin consultar todavía hoy");
esperar((await cifra("Consultas realizadas")) === "7", "7 consultas en 30 días (sin las de hace 40 días ni las de otro bufete)");
esperar((await cifra("Consultas exitosas")) === "85,7 %", "85,7 % exitosas (6 de 7: no encontrado cuenta como respuesta de la fuente)");
esperar(await visible(p.getByText("5 con datos · 1 fallaron · 1 no encontradas")), "con el detalle de las que fallaron y no se encontraron");
esperar((await cifra("Tiempo ahorrado")) === "15 min", "tiempo ahorrado: 5 × 3 min = 15 min");
esperar(await visible(p.getByText("Rama Judicial (CPNU)")), "consultas por fuente");
esperar(await visible(p.getByText("7 consultas · 85,7 % exitosas · 1 fallaron · 2 s en promedio")), "con éxito y tiempo promedio por fuente");

// Gráfica: 30 columnas, leyenda, tooltip con mouse y teclado, tabla
const columnas = p.getByRole("button", { name: /consultados, .* no encontrados, .* no consultados/ });
esperar((await columnas.count()) === 30, "30 días en la gráfica");
esperar(await visible(p.getByText("No consultados (falló la fuente)")), "la gráfica tiene leyenda");
await columnas.last().hover();
const tip = p.getByRole("tooltip");
esperar(await visible(tip), "tooltip al pasar el mouse por un día");
esperar((await tip.textContent())?.includes("Consultados:3") && (await tip.textContent())?.includes("falló la fuente):1"), "el tooltip de hoy dice 3 consultados y 1 no consultado");
await columnas.first().focus();
esperar(await visible(p.getByRole("tooltip")), "tooltip también con el teclado");
await p.getByText("Ver como tabla").click();
esperar(await visible(p.getByRole("columnheader", { name: "No encontrados" })), "la gráfica tiene vista de tabla");

// No consultados lleva a la lista
await p.getByRole("link", { name: /No consultados/ }).click();
await p.waitForURL(/\/app\/procesos\/no-consultados$/);
esperar(true, "'No consultados' lleva a la lista de procesos no consultados");

// Inicio: botón para el admin
await p.goto(`${BASE}/app`);
esperar(await visible(p.getByRole("link", { name: "Monitor de consultas" })), "en Inicio el admin tiene el botón Monitor de consultas");

// Celular: sin desplazamiento horizontal
const pm = await entrar(admin.email, 390);
await pm.goto(`${BASE}/app/consultas`);
esperar(await pm.evaluate(() => document.documentElement.scrollWidth <= 390), "sin desplazamiento horizontal en celular (390 px)");

await nav.close();
// Limpieza
for (const u of [admin, abogado, otro]) await fetch(`${SB}/auth/v1/admin/users/${u.id}`, { method: "DELETE", headers: H });
await rest(`organizaciones?id=in.(${org},${orgOtro})`, { method: "DELETE" });

if (fallas) {
  console.log(`\n${fallas} prueba(s) fallaron`);
  process.exit(1);
}
console.log("\nTODAS LAS PRUEBAS DEL MONITOR DE CONSULTAS PASARON");
