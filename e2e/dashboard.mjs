// Prueba del tablero de inicio. Requiere Supabase local + CPNU falso + app con CPNU_BASE_URL.
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const BASE = process.argv[2] ?? "http://localhost:3000";
const CPNU = "http://127.0.0.1:4448";
const CAPTURAS = process.env.CAPTURAS ?? os.tmpdir();
const t = Date.now().toString(36);
let fallas = 0;
const esperar = (cond, msg) => {
  console.log(cond ? "  ok " : "  FALLÓ", msg);
  if (!cond) fallas++;
};
const visible = (loc, timeout = 15000) => loc.waitFor({ timeout }).then(() => true, () => false);

const nav = await chromium.launch();
const ctx = await nav.newContext({ viewport: { width: 1280, height: 900 } });
const p = await ctx.newPage();
await p.goto(`${BASE}/registro`);
await p.fill("#nombre", "Diana Tablero");
await p.fill("#bufete", `Bufete Tablero ${t}`);
await p.fill("#email", `diana.${t}@prueba.co`);
await p.fill("#password", "ClaveSegura123");
await p.click("button[type=submit]");
await p.waitForURL(/\/app$/);
esperar(await visible(p.getByText("Empieza registrando tus procesos")), "bufete sin procesos: invita a registrar");

for (const [r, alias] of [["11001310300220260000300", "Ejecutivo Uno"], ["11001310300220260000400", "Verbal Dos"]]) {
  await p.goto(`${BASE}/app/procesos/nuevo`);
  await p.fill("#radicado", r);
  await p.fill("#alias", alias);
  await p.getByRole("button", { name: "Registrar proceso" }).click();
  await p.waitForURL(/\/app\/procesos\/[0-9a-f-]+/, { timeout: 60000 });
}
// Una actuación nueva hoy en "Ejecutivo Uno"
const hoy = new Date().toISOString().slice(0, 10);
await p.goto(`${BASE}/app/procesos?q=Ejecutivo`);
await p.getByRole("link", { name: "Ejecutivo Uno" }).first().click();
await fetch(`${CPNU}/__agregar?radicado=11001310300220260000300&actuacion=Auto%20Libra%20Mandamiento&fecha=${hoy}`, { method: "POST" });
await p.getByRole("button", { name: "Consultar ahora" }).click();
await visible(p.getByText("Auto Libra Mandamiento"));

await p.goto(`${BASE}/app`);
const cifra = async (etiqueta) => (await p.getByText(etiqueta, { exact: true }).locator("xpath=following-sibling::p[1]").textContent())?.trim();
esperar((await cifra("Procesos vigilados")) === "2", "procesos vigilados = 2");
esperar((await cifra("Cambios hoy")) === "1", "cambios hoy = 1");
esperar((await cifra("Cambios en 7 días")) === "1", "cambios en 7 días = 1");
esperar(await visible(p.getByText("Actuaciones por semana")), "gráfica de actuaciones por semana");
const barras = p.getByRole("button", { name: /Semana del/ });
esperar((await barras.count()) === 12, "12 semanas en la gráfica");
await barras.last().hover();
esperar(await visible(p.getByRole("tooltip")), "tooltip al pasar el mouse por una semana");
await barras.first().focus();
esperar(await visible(p.getByRole("tooltip")), "tooltip también con el teclado");
await p.getByText("Ver como tabla").click();
esperar(await visible(p.locator("details table")), "la gráfica tiene vista de tabla");
esperar(await visible(p.getByRole("link", { name: "Ejecutivo Uno" })), "últimos cambios muestra el proceso");
esperar(await visible(p.getByText("Diana Tablero").first()), "procesos por responsable");
await p.getByText("Ver como tabla").click();
await p.mouse.move(0, 0);
await p.screenshot({ path: path.join(CAPTURAS, "tablero-desktop.png"), fullPage: true });

const m = await (await nav.newContext({ viewport: { width: 390, height: 844 }, storageState: await ctx.storageState() })).newPage();
await m.goto(`${BASE}/app`);
await m.screenshot({ path: path.join(CAPTURAS, "tablero-movil.png"), fullPage: true });
const ancho = await m.evaluate(() => document.documentElement.scrollWidth);
esperar(ancho <= 390, `sin desplazamiento horizontal en celular (${ancho}px)`);
await nav.close();
if (fallas) {
  console.log(`\n${fallas} prueba(s) fallaron`);
  process.exit(1);
}
console.log("\nTODAS LAS PRUEBAS DEL TABLERO PASARON");
