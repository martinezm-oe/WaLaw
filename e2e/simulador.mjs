// Prueba del simulador de precios en /planes (página pública, no necesita base de datos).
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const BASE = process.argv[2] ?? "http://localhost:3000";
const CAPTURAS = process.env.CAPTURAS ?? os.tmpdir();
let fallas = 0;
const esperar = (cond, msg) => {
  console.log(cond ? "  ok " : "  FALLÓ", msg);
  if (!cond) fallas++;
};
const visible = (loc, timeout = 10000) => loc.waitFor({ timeout }).then(() => true, () => false);
// Los precios se escriben con punto de miles; algunos sistemas usan un espacio especial después del "$"
const plano = (s) => (s ?? "").replace(/\s+/g, " ");

const nav = await chromium.launch();
const d = await (await nav.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
await d.goto(`${BASE}/planes`);
const resultado = d.locator("[data-simulacion]");
const tarjetaElegida = () => d.locator("[data-plan]").filter({ hasText: "Recomendado para tu bufete" }).getAttribute("data-plan");

console.log("Valores iniciales");
esperar(await visible(d.getByRole("heading", { name: "Calcula cuánto pagarías" })), "la página de planes tiene el simulador");
esperar(plano(await resultado.textContent()).includes("Profesional: $ 349.000") || /Profesional: \$\s?349\.000/.test(plano(await resultado.textContent())), "150 procesos → Profesional $349.000/mes");
esperar((await tarjetaElegida()) === "profesional", "resalta la tarjeta del plan que le sirve");

console.log("Cambiar procesos y personas");
await d.fill("#sim-procesos", "80");
await d.fill("#sim-personas", "2");
esperar(/Básico: \$\s?149\.000/.test(plano(await resultado.textContent())), "80 procesos y 2 personas → Básico");
esperar((await tarjetaElegida()) === "basico", "la tarjeta resaltada cambia al Básico");
esperar(await visible(d.getByText(/Revisarlos a mano cada día hábil tomaría unas 88 horas al mes/)), "estima el tiempo de revisarlos a mano (80 × 3 min × 22 días)");
await d.fill("#sim-personas", "6");
esperar(/Profesional/.test(plano(await resultado.textContent())), "con 6 personas ya no alcanza el Básico (máx. 3)");
await d.getByRole("button", { name: "1.000" }).click();
esperar((await d.inputValue("#sim-procesos")) === "1000", "los atajos llenan la cantidad");
esperar(/Firma: \$\s?749\.000/.test(plano(await resultado.textContent())), "1.000 procesos → Firma");
esperar((await d.getByRole("button", { name: "1.000" }).getAttribute("aria-pressed")) === "true", "el atajo elegido queda marcado");

console.log("Anual");
await d.getByRole("radio", { name: /Anual/ }).click();
esperar(/Firma: \$\s?7\.490\.000 \/año/.test(plano(await resultado.textContent())), "en anual muestra el valor del año");
esperar(await visible(d.getByText(/Pagando el año ahorras \$\s?1\.498\.000/)), "y cuánto se ahorra");

console.log("Casos especiales");
await d.fill("#sim-procesos", "5000");
esperar(await visible(d.getByText(/armamos un plan a la medida/)), "más de 2.000 procesos → plan a la medida");
esperar(await visible(d.locator("[aria-live]").getByRole("link", { name: "Hablemos" })), "con enlace para hablar");
await d.fill("#sim-procesos", "");
esperar(await visible(d.getByText("Escribe cuántos procesos vigilan para ver el plan y el valor.")), "vacío: pide la cantidad sin romperse");
await d.fill("#sim-procesos", "1.200");
esperar(/Firma/.test(plano(await resultado.textContent())), "entiende «1.200» con punto de miles");
await d.screenshot({ path: path.join(CAPTURAS, "simulador-escritorio.png"), fullPage: true });

console.log("Celular");
const m = await (await nav.newContext({ viewport: { width: 390, height: 844 } })).newPage();
await m.goto(`${BASE}/planes`);
await m.fill("#sim-procesos", "300");
esperar(/Profesional/.test(plano(await m.locator("[data-simulacion]").textContent())), "en el celular también calcula");
esperar((await m.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)) <= 0, "sin scroll horizontal a 390 px");
await m.screenshot({ path: path.join(CAPTURAS, "simulador-celular.png"), fullPage: false });
const itemProcesos = m.locator("li").filter({ hasText: /^Hasta 100 procesos$/ });
esperar((await itemProcesos.count()) === 1 && (await itemProcesos.locator("> *").count()) === 2, "«Hasta 100 procesos» sin espacios de más alrededor del número");
esperar(await m.getByText("Revisión en la Rama Judicial cada madrugada y cada tarde").first().isVisible(), "los planes dicen que revisa madrugada y tarde (no «consulta diaria»)");

await nav.close();
console.log(fallas === 0 ? "\nTODO OK" : `\n${fallas} FALLAS`);
process.exit(fallas === 0 ? 0 : 1);
