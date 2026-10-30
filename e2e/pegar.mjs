// Prueba de punta a punta de "Pegar radicados" (asistente de 3 pasos: Carga → Búsqueda → Informe).
// Requiere: Supabase local + CPNU falso + app con CPNU_BASE_URL apuntando al falso:
//   npx tsx tests/servidor-cpnu-falso.ts &
//   CPNU_BASE_URL=http://127.0.0.1:4448 npm start
//   node e2e/pegar.mjs
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const ExcelJS = require("exceljs");

const BASE = process.argv[2] ?? "http://localhost:3000";
const CAPTURAS = process.env.CAPTURAS ?? os.tmpdir();
const t = Date.now().toString(36);
let fallas = 0;
const esperar = (cond, msg) => {
  console.log(cond ? "  ok " : "  FALLÓ", msg);
  if (!cond) fallas++;
};
const visible = (loc, timeout = 15000) => loc.waitFor({ timeout }).then(() => true, () => false);

const navegador = await chromium.launch();
const p = await (await navegador.newContext({ viewport: { width: 390, height: 844 } })).newPage();

// Bufete nuevo
await p.goto(`${BASE}/registro`);
await p.fill("#nombre", "Andrés Pegado");
await p.fill("#bufete", `Bufete Pegado ${t}`);
await p.fill("#email", `andres.${t}@prueba.co`);
await p.fill("#password", "ClaveSegura123");
await p.check("input[name=acepto]");
await p.click("button[type=submit]");
await p.waitForURL(/\/app$/);

// Un proceso ya registrado antes (para probar "ya estaba registrado")
await p.goto(`${BASE}/app/procesos/nuevo`);
await p.fill("#radicado", "11001310300220260000100");
await p.getByRole("button", { name: "Registrar proceso" }).click();
await p.waitForURL(/\/app\/procesos\/[0-9a-f-]+\?nuevo=1/, { timeout: 60000 });

// Entrada desde "Registrar procesos"
await p.goto(`${BASE}/app/procesos/nuevo`);
await p.getByRole("link", { name: "Pegar radicados" }).click();
await p.waitForURL(/\/app\/procesos\/pegar$/);
esperar(await visible(p.getByRole("heading", { name: "Pegar radicados" })), "abre el asistente desde Registrar procesos");
esperar((await p.locator("[aria-current=step]").innerText()).includes("Carga"), "empieza en el paso Carga");

const revisar = p.getByRole("button", { name: "Revisar radicados" });
esperar(await revisar.isDisabled(), "sin radicados no deja revisar");

// Pegado mixto: encabezado, guiones, varios en una línea, repetido, inválido, ya registrado, inexistente
const pegado = [
  "Radicado",
  "05001-31-03-008-2019-00450-00",
  "11001310300120200012300 11001310300220260000200",
  "05001310300820190045000", // repetido
  "12345", // inválido
  "11001310300220260000100", // ya registrado
  "11001-31-03-001-2099-00001-00", // no existe en la fuente
].join("\n");
await p.fill("#radicados", pegado);
esperar(await visible(p.getByText("5 radicados válidos · 1 inválido · 1 repetido")), "cuenta en vivo válidos, inválidos y repetidos");

await revisar.click();
esperar(await visible(p.getByText(/4 radicados nuevos/)), "la revisión encuentra 4 nuevos (quita el ya registrado)");
await p.getByText(/no se registrarán \(ver por qué\)/).click();
esperar(await visible(p.getByText("Ya estaba registrado en el bufete").first()), "explica el ya registrado");
esperar(await visible(p.getByText(/Tiene 5 dígitos/).first()), "explica el inválido");
esperar(await visible(p.getByText(/Repetido en lo pegado/).first()), "explica el repetido");
await p.screenshot({ path: path.join(CAPTURAS, "pegar-revision.png"), fullPage: true });

// Corregir vuelve a la caja sin perder lo pegado
await p.getByRole("button", { name: "Corregir la lista" }).click();
esperar((await p.inputValue("#radicados")) === pegado, "corregir conserva lo pegado");
await revisar.click();

// Paso 2 y 3
await p.getByRole("button", { name: /Registrar y buscar 4 procesos/ }).click();
esperar(await visible(p.getByText("Carga terminada"), 90000), "llega al informe final");
esperar((await p.locator("[aria-current=step]").innerText()).includes("Informe"), "el paso actual es Informe");
const tarjeta = (texto) => p.locator("dl > div").filter({ hasText: texto }).locator("dd").innerText();
esperar((await tarjeta("Encontrados y vigilados")) === "3", "3 encontrados");
esperar((await tarjeta("No encontrados en la fuente")) === "1", "1 no encontrado (sin inventar datos)");
esperar((await tarjeta("Ya estaban registrados")) === "1", "1 ya registrado");
esperar((await tarjeta("Inválidos")) === "1", "1 inválido");
esperar((await tarjeta("Repetidos en lo pegado")) === "1", "1 repetido");
esperar(await visible(p.getByText("Juzgado 008 Civil del Circuito de Medellín")), "el informe muestra el despacho real de la fuente");
esperar(await visible(p.getByText(/1 radicado no aparece en la Rama Judicial\. Revisa los 23 dígitos/)), "explica qué hacer con el no encontrado");
const ancho = await p.evaluate(() => document.documentElement.scrollWidth);
esperar(ancho <= 390, `sin scroll horizontal en celular (${ancho}px)`);
await p.screenshot({ path: path.join(CAPTURAS, "pegar-informe.png"), fullPage: true });

// Informe descargable
const [descarga] = await Promise.all([p.waitForEvent("download"), p.getByRole("button", { name: /Descargar informe/ }).click()]);
esperar(/walaw-informe-carga-\d{4}-\d{2}-\d{2}\.xlsx/.test(descarga.suggestedFilename()), "nombre del informe en español con fecha");
const ruta = path.join(CAPTURAS, "informe-carga.xlsx");
await descarga.saveAs(ruta);
const libro = new ExcelJS.Workbook();
await libro.xlsx.readFile(ruta);
const hoja = libro.worksheets[0];
const filas = [];
hoja.eachRow((r, n) => n > 1 && filas.push([String(r.getCell(1).value), String(r.getCell(2).value)]));
esperar(filas.length === 7, `el Excel tiene 4 registrados + 3 no registrados (${filas.length})`);
esperar(filas.some(([r, res]) => r === "05001-31-03-008-2019-00450-00" && res === "Encontrado y vigilado"), "Excel: encontrado");
esperar(filas.some(([r, res]) => r === "11001-31-03-001-2099-00001-00" && res === "No encontrado en la fuente"), "Excel: no encontrado");
esperar(filas.some(([, res]) => res === "Radicado inválido"), "Excel: inválido");

// Los procesos quedaron en la lista, con su primera consulta hecha
await p.getByRole("link", { name: "Ver mis procesos" }).click();
await p.waitForURL(/\/app\/procesos$/);
esperar(await visible(p.getByText("5 procesos vigilados")), "la lista muestra los 5 procesos");
esperar(!(await p.getByText("Consultando la Rama Judicial").isVisible()), "no quedaron pendientes por consultar");

// Pegar otra vez lo mismo: no hay nuevos
await p.goto(`${BASE}/app/procesos/pegar`);
await p.fill("#radicados", "05001310300820190045000\n11001310300120200012300");
await p.getByRole("button", { name: "Revisar radicados" }).click();
esperar(await visible(p.getByText("No hay radicados nuevos:")), "si todos ya están, lo dice y no deja registrar");
esperar((await p.getByRole("button", { name: /Registrar y buscar/ }).count()) === 0, "sin botón de registrar");

await navegador.close();
console.log(fallas === 0 ? "\nPegar radicados: TODO OK" : `\n${fallas} FALLAS`);
process.exit(fallas ? 1 : 0);
