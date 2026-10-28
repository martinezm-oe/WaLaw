// Auditoría de calidad: accesibilidad (axe), desbordes en celular, errores de consola y PWA.
// Requiere Supabase local + CPNU falso + app corriendo.
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const { AxeBuilder } = require("@axe-core/playwright");
const BASE = process.argv[2] ?? "http://localhost:3000";
const t = Date.now().toString(36);
const hallazgos = [];

const nav = await chromium.launch();
const ctx = await nav.newContext({ viewport: { width: 390, height: 844 } });
const p = await ctx.newPage();
const erroresConsola = [];
p.on("console", (m) => m.type() === "error" && erroresConsola.push(`${p.url()} → ${m.text()}`));
p.on("pageerror", (e) => erroresConsola.push(`${p.url()} → ${e.message}`));

async function auditar(ruta, nombre, pagina = p) {
  await pagina.goto(`${BASE}${ruta}`);
  await pagina.waitForLoadState("networkidle");
  const ancho = await pagina.evaluate(() => document.documentElement.scrollWidth);
  const vw = pagina.viewportSize().width;
  if (ancho > vw) hallazgos.push(`${nombre} (${vw}px): desborde horizontal de ${ancho - vw}px`);
  const r = await new AxeBuilder({ page: pagina }).withTags(["wcag2a", "wcag2aa"]).analyze();
  for (const v of r.violations) {
    hallazgos.push(`${nombre} (${vw}px): [${v.impact}] ${v.id} — ${v.help} (${v.nodes.length}) → ${v.nodes.slice(0, 2).map((n) => n.target.join(" ")).join(" | ")}`);
  }
}

// Páginas públicas
for (const [ruta, nombre] of [["/", "Inicio público"], ["/planes", "Planes"], ["/ingresar", "Ingresar"], ["/registro", "Registro"], ["/recuperar", "Recuperar"], ["/privacidad", "Política de datos"], ["/terminos", "Términos"], ["/invitacion/inexistente", "Invitación inválida"], ["/no-existe", "404"]]) {
  await auditar(ruta, nombre);
}

// App con datos
await p.goto(`${BASE}/registro`);
await p.fill("#nombre", "Auditoría Walaw");
await p.fill("#bufete", `Bufete Auditoría ${t}`);
await p.fill("#email", `audit.${t}@prueba.co`);
await p.fill("#password", "ClaveSegura123");
await p.check("input[name=acepto]");
await p.click("button[type=submit]");
await p.waitForURL(/\/app$/);
await auditar("/app", "Inicio vacío");
await p.goto(`${BASE}/app/procesos/nuevo`);
await p.fill("#radicado", "05001310300820190045000");
await p.getByRole("button", { name: "Registrar proceso" }).click();
await p.waitForURL(/\/app\/procesos\/[0-9a-f-]+/, { timeout: 60000 });
const detalle = new URL(p.url()).pathname;
for (const [ruta, nombre] of [
  ["/app", "Tablero"],
  ["/app/procesos", "Procesos"],
  ["/app/procesos/nuevo", "Registrar"],
  ["/app/procesos/pegar", "Pegar radicados"],
  ["/app/procesos/verificar", "¿Cuáles me faltan?"],
  [detalle, "Detalle"],
  ["/app/procesos/no-consultados", "No consultados"],
  ["/app/notificaciones", "Avisos"],
  ["/app/equipo", "Equipo"],
  ["/app/reportes", "Reportes"],
  ["/app/consultas", "Consultas"],
  ["/app/semana", "Tu semana"],
  ["/app/ajustes", "Ajustes"],
  ["/app/ayuda", "Ayuda"],
]) {
  await auditar(ruta, nombre);
}
const desk = await (await nav.newContext({ viewport: { width: 1280, height: 900 }, storageState: await ctx.storageState() })).newPage();
for (const [ruta, nombre] of [["/app", "Tablero"], ["/app/procesos", "Procesos"], [detalle, "Detalle"]]) await auditar(ruta, nombre, desk);

// PWA: manifest válido, íconos accesibles y service worker registrado (solo en producción)
const manifest = await (await fetch(`${BASE}/manifest.webmanifest`)).json();
for (const i of manifest.icons) {
  const r = await fetch(`${BASE}${i.src}`);
  if (!r.ok) hallazgos.push(`PWA: ícono ${i.src} responde ${r.status}`);
}
if (!manifest.icons.some((i) => i.sizes === "512x512" && i.purpose === "maskable")) hallazgos.push("PWA: falta ícono maskable 512");
await p.goto(`${BASE}/app`);
const sw = await p.evaluate(async () => {
  const r = await navigator.serviceWorker?.getRegistration();
  if (r) return true;
  await new Promise((ok) => setTimeout(ok, 2000));
  return Boolean(await navigator.serviceWorker?.getRegistration());
});
if (!sw) hallazgos.push("PWA: el service worker no se registró");
const offline = await fetch(`${BASE}/offline.html`);
if (!offline.ok) hallazgos.push("PWA: falta la página sin conexión");

// El 404 de la página inexistente es esperado
for (const e of erroresConsola.filter((x) => !x.includes("/no-existe"))) hallazgos.push(`Consola: ${e}`);
// Encabezados de seguridad
const h = (await fetch(BASE)).headers;
if (h.get("x-frame-options") !== "DENY") hallazgos.push("Seguridad: falta X-Frame-Options");
if (h.get("x-powered-by")) hallazgos.push("Seguridad: se expone X-Powered-By");
await nav.close();
console.log(hallazgos.length ? hallazgos.map((h) => "• " + h).join("\n") : "Sin hallazgos");
console.log(`\n${hallazgos.length} hallazgo(s)`);
process.exit(hallazgos.length ? 1 : 0);
