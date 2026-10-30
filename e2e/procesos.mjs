// Prueba de punta a punta del registro de procesos (uno y carga masiva).
// Requiere: Supabase local + CPNU falso + app con CPNU_BASE_URL apuntando al falso:
//   npx tsx tests/servidor-cpnu-falso.ts &
//   CPNU_BASE_URL=http://127.0.0.1:4448 npm start
//   node e2e/procesos.mjs
import fs from "node:fs";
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

// Registro de un bufete nuevo
await p.goto(`${BASE}/registro`);
await p.fill("#nombre", "Laura Procesos");
await p.fill("#bufete", `Bufete Procesos ${t}`);
await p.fill("#email", `laura.${t}@prueba.co`);
await p.fill("#password", "ClaveSegura123");
await p.check("input[name=acepto]");
await p.click("button[type=submit]");
await p.waitForURL(/\/app$/);

// Lista vacía
await p.goto(`${BASE}/app/procesos`);
esperar(await visible(p.getByText("Aún no tienes procesos registrados.")), "estado vacío amable");

// 1. Registrar un proceso
await p.goto(`${BASE}/app/procesos/nuevo`);
const boton = p.getByRole("button", { name: "Registrar proceso" });
await p.fill("#radicado", "05001-31-03-008");
esperar(await boton.isDisabled(), "botón deshabilitado con radicado incompleto");
await p.fill("#radicado", "05001-31-03-008-2019-00450-00");
esperar(await visible(p.getByText("✓ 23 dígitos")), "valida los 23 dígitos aunque tenga guiones");
await p.fill("#alias", "Pertenencia Medellín");
await boton.click();
await p.waitForURL(/\/app\/procesos\/[0-9a-f-]+\?nuevo=1/, { timeout: 60000 });
esperar(await visible(p.getByText("Encontramos 95 actuaciones")), "primera consulta inmediata trae las 95 actuaciones");
esperar(await visible(p.getByText("Al día")), "estado Al día");
await p.screenshot({ path: path.join(CAPTURAS, "proceso-detalle.png"), fullPage: false });

// 2. Duplicado
await p.goto(`${BASE}/app/procesos/nuevo`);
await p.fill("#radicado", "05001310300820190045000");
await p.getByRole("button", { name: "Registrar proceso" }).click();
esperar(await visible(p.getByText("Ese proceso ya está registrado en tu bufete.")), "no deja registrar duplicados");

// 3. Plantilla descargable
const [descarga] = await Promise.all([p.waitForEvent("download"), p.getByText("Descargar plantilla").click()]);
const rutaPlantilla = path.join(CAPTURAS, "plantilla.xlsx");
await descarga.saveAs(rutaPlantilla);
const plantilla = new ExcelJS.Workbook();
await plantilla.xlsx.readFile(rutaPlantilla);
esperar(plantilla.getWorksheet("Procesos")?.getCell("A1").value === "Radicado", "la plantilla trae las columnas");

// 4. Carga masiva usando la plantilla descargada
const hoja = plantilla.getWorksheet("Procesos");
hoja.getCell("A2").value = "11001310300120200012300";           // válido
hoja.getCell("C2").value = "Ejecutivo Bogotá";
hoja.getCell("D2").value = `laura.${t}@prueba.co`;
hoja.getCell("A3").value = "05001310300820190045000";           // ya registrado
hoja.getCell("A4").value = "123";                               // inválido
hoja.getCell("A5").value = 11001310300120200012300;             // número: dañado por Excel
hoja.getCell("A6").value = "11001-31-03-001-2099-00001-00";     // no existe en la Rama
hoja.getCell("D6").value = "alguien@deotrolado.co";             // responsable que no es del equipo
hoja.getCell("A7").value = "11001310300120200012300";           // repetido en el archivo
const rutaCarga = path.join(CAPTURAS, "carga.xlsx");
await plantilla.xlsx.writeFile(rutaCarga);

esperar(await visible(p.getByText("Elegir archivo")), "botón para elegir el archivo en español");
esperar(await p.getByRole("button", { name: "Cargar procesos" }).isDisabled(), "sin archivo no deja cargar");
await p.setInputFiles("#archivo", rutaCarga);
esperar((await p.locator("[data-prueba=archivo-elegido]").innerText()) === "carga.xlsx", "muestra el nombre del archivo elegido");
await p.getByRole("button", { name: "Cargar procesos" }).click();
esperar(await visible(p.getByText(/Se registraron\s*2\s*procesos/)), "registra los 2 válidos");
esperar(await visible(p.getByText("Ya estaba registrado.")), "avisa el ya registrado");
esperar(await visible(p.getByText("El radicado debe tener 23 dígitos.")), "avisa el radicado corto");
esperar(await visible(p.getByText(/Excel convirtió el radicado en número/)), "detecta el radicado dañado por Excel");
esperar(await visible(p.getByText("Está repetido en el archivo.")), "detecta repetidos en el archivo");
esperar((await p.locator("[data-prueba=archivo-elegido]").innerText()) === "Ningún archivo elegido", "tras cargar se limpia el archivo elegido");
esperar(await visible(p.getByText(/no es de tu equipo/)), "avisa responsable que no es del equipo");
await p.screenshot({ path: path.join(CAPTURAS, "carga-masiva.png"), fullPage: true });

// 5. La lista hace la primera consulta de los pendientes
await p.goto(`${BASE}/app/procesos`);
await p.waitForFunction(() => !document.body.innerText.includes("Consultando la Rama Judicial"), null, { timeout: 60000 });
await p.reload();
esperar(await visible(p.getByText("3 procesos vigilados")), "la lista muestra 3 procesos");
const tarjetas = p.locator("ul.grid > li");
esperar((await tarjetas.getByText("No encontrado", { exact: true }).count()) === 1, "el radicado inexistente queda 'No encontrado' (sin inventar)");
esperar((await tarjetas.getByText("Al día", { exact: true }).count()) === 2, "los otros dos quedan Al día");
esperar(await visible(tarjetas.getByText("Radicado sin datos en la Rama")), "el no encontrado dice que la Rama no tiene datos (antes solo 'Proceso')");
esperar(
  (await tarjetas.locator("[data-prueba=partes-lista]").first().innerText()).includes(" contra "),
  "la lista muestra quién demanda a quién (celular)"
);
esperar((await tarjetas.locator("[data-prueba=partes-lista]").count()) === 2, "sin partes inventadas para el no encontrado");
{
  // En el celular el despacho y las partes se leen completos (antes se cortaban: "Juzgado 001 Civil del Circuito …" sin la ciudad)
  const cortados = await tarjetas.locator("[data-prueba=titulo-lista], [data-prueba=partes-lista]").evaluateAll((els) =>
    els.filter((e) => e.scrollHeight > e.clientHeight + 1 || e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent)
  );
  esperar(cortados.length === 0, `despacho y partes completos en el celular${cortados.length ? `: ${cortados.join(" | ")}` : ""}`);
}
await p.screenshot({ path: path.join(CAPTURAS, "procesos-lista.png"), fullPage: true });

// 6. Búsqueda y filtros
await p.fill("input[name=q]", "Bogotá");
await p.getByRole("button", { name: "Filtrar" }).click();
await p.waitForURL(/q=Bogot/);
esperar(await visible(p.getByText("1 proceso vigilado")), "buscar por alias");
await p.goto(`${BASE}/app/procesos?q=0500131`);
esperar(await visible(p.getByText("1 proceso vigilado")), "buscar por parte del radicado");
await p.goto(`${BASE}/app/procesos?estado=no_encontrado`);
esperar(await visible(p.getByText("1 proceso vigilado")), "filtrar por estado");
await p.goto(`${BASE}/app/procesos?responsable=sin`);
esperar(await visible(p.getByText("1 proceso vigilado")), "filtrar sin responsable");

const desk = await (await navegador.newContext({ viewport: { width: 1280, height: 800 }, storageState: await p.context().storageState() })).newPage();
await desk.goto(`${BASE}/app/procesos`);
esperar(
  (await desk.locator("table [data-prueba=partes-lista]").first().innerText()).includes(" contra "),
  "la lista muestra quién demanda a quién (computador)"
);
{
  // En computador las partes tienen espacio (antes la columna medía lo que el radicado y se leía solo el demandante)
  const ancho = await desk.locator("table [data-prueba=partes-lista]").first().evaluate((e) => e.getBoundingClientRect().width);
  esperar(ancho >= 220, `las partes se leen en computador (ancho ${Math.round(ancho)} px)`);
}
await desk.screenshot({ path: path.join(CAPTURAS, "procesos-desktop.png") });
{
  // Un clic en cualquier parte de la fila abre el proceso (antes solo el radicado era enlace)
  const fila = desk.locator("[data-prueba=fila-proceso]").first();
  await fila.locator("td").nth(0).locator("input").check();
  esperar(new URL(desk.url()).pathname === "/app/procesos", "marcar la casilla de la fila no abre el proceso");
  await fila.locator("td").nth(0).locator("input").uncheck();
  await fila.locator("[data-prueba=partes-lista]").click();
  await desk.waitForURL(/\/app\/procesos\/[0-9a-f-]+$/, { timeout: 15_000 }).catch(() => {});
  esperar(/\/app\/procesos\/[0-9a-f-]+$/.test(desk.url()), "clic en las partes (computador) abre el proceso");
}
{
  // Direcciones por costumbre: /login lleva a Ingresar (antes "página no encontrada")
  const r = await fetch(`${BASE}/login`, { redirect: "manual" });
  esperar([307, 308].includes(r.status) && r.headers.get("location")?.endsWith("/ingresar"), `/login lleva a /ingresar (${r.status})`);
}

await navegador.close();
fs.rmSync(rutaCarga, { force: true });
if (fallas) {
  console.log(`\n${fallas} prueba(s) fallaron`);
  process.exit(1);
}
console.log("\nTODAS LAS PRUEBAS DE PROCESOS PASARON");
