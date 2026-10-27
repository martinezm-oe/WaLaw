// Prueba de reportes Excel y acciones masivas. Requiere Supabase local + CPNU falso + app.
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

const nav = await chromium.launch();
const ctx = await nav.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true });
const p = await ctx.newPage();
p.on("dialog", (d) => d.accept());
await p.goto(`${BASE}/registro`);
await p.fill("#nombre", "Rosa Reportes");
await p.fill("#bufete", `Bufete Reportes ${t}`);
await p.fill("#email", `rosa.${t}@prueba.co`);
await p.fill("#password", "ClaveSegura123");
await p.check("input[name=acepto]");
await p.click("button[type=submit]");
await p.waitForURL(/\/app$/);
for (const [r, alias] of [["05001310300820190045000", "Pertenencia"], ["11001310300120200012300", "Ejecutivo"]]) {
  await p.goto(`${BASE}/app/procesos/nuevo`);
  await p.fill("#radicado", r);
  await p.fill("#alias", alias);
  await p.getByRole("button", { name: "Registrar proceso" }).click();
  await p.waitForURL(/\/app\/procesos\/[0-9a-f-]+/, { timeout: 60000 });
}

async function bajar(accion) {
  const [d] = await Promise.all([p.waitForEvent("download"), accion()]);
  const ruta = path.join(CAPTURAS, d.suggestedFilename());
  await d.saveAs(ruta);
  const libro = new ExcelJS.Workbook();
  await libro.xlsx.readFile(ruta);
  return { libro, nombre: d.suggestedFilename() };
}

await p.goto(`${BASE}/app/reportes`);
const proc = await bajar(() => p.locator("form[action='/app/reportes/procesos'] button").click());
const hp = proc.libro.getWorksheet("Procesos");
esperar(/^walaw-procesos-\d{4}-\d{2}-\d{2}\.xlsx$/.test(proc.nombre), `nombre de archivo claro (${proc.nombre})`);
esperar(hp.rowCount === 3 && hp.getCell("A1").value === "Radicado", "Excel de procesos: encabezado + 2 procesos");
const fechaUlt = hp.getRow(2).getCell(9).value;
esperar(fechaUlt instanceof Date, "las fechas quedan como fechas de Excel (se pueden ordenar)");
esperar(["Al día"].includes(hp.getRow(2).getCell(8).value), "estado en español");

await p.fill("#desde", "2026-07-01");
await p.fill("#hasta", "2026-07-31");
const act = await bajar(() => p.locator("form[action='/app/reportes/actuaciones'] button").click());
const ha = act.libro.getWorksheet("Actuaciones");
const fechas = [];
ha.eachRow((r, n) => n > 1 && fechas.push(r.getCell(1).value));
esperar(fechas.length > 0 && fechas.every((f) => f instanceof Date && f.toISOString().slice(0, 7) === "2026-07"), `actuaciones solo de julio (${fechas.length})`);
await p.fill("#desde", "2020-01-01");
await p.fill("#hasta", "2020-01-31");
const vacio = await bajar(() => p.locator("form[action='/app/reportes/actuaciones'] button").click());
esperar(vacio.libro.getWorksheet("Actuaciones").rowCount === 1, "rango sin actuaciones: solo encabezado");

const reg = await bajar(() => p.getByRole("link", { name: "Descargar Excel" }).click());
const res = reg.libro.getWorksheet("Resumen");
esperar(res.getRow(2).getCell(1).value === "Rosa Reportes" && res.getRow(2).getCell(4).value === 2, "informe de registro: Rosa tiene 2 procesos");
esperar(reg.libro.getWorksheet("Detalle").rowCount === 3, "informe de registro: hoja de detalle");

// Acciones masivas
await p.goto(`${BASE}/app/procesos`);
await p.getByLabel("Seleccionar todos los de esta página").check();
esperar(await visible(p.getByText("2 seleccionados")), "seleccionar todos muestra la barra de acciones");
await p.getByRole("toolbar").getByLabel("Responsable").selectOption("");
await p.getByRole("button", { name: "Asignar" }).click();
esperar(await visible(p.getByText("Se quitó el responsable de 2 procesos.")), "asignar (quitar) responsable a varios");
await p.goto(`${BASE}/app/procesos?responsable=sin`);
esperar(await visible(p.getByText("2 procesos vigilados")), "quedan sin responsable");
await p.locator('table input[name="ids"]').first().check();
await p.screenshot({ path: path.join(CAPTURAS, "masivo.png") });
await p.getByRole("button", { name: "Archivar" }).click();
esperar(await visible(p.getByText("1 proceso archivado.")), "archivar uno");
await p.goto(`${BASE}/app/procesos?archivados=1`);
esperar(await visible(p.getByText("1 archivados (sin vigilancia diaria)")), "vista de archivados");
await p.getByLabel("Seleccionar todos los de esta página").check();
await p.getByRole("button", { name: "Reactivar" }).click();
await p.waitForTimeout(1500);
await p.screenshot({ path: path.join(CAPTURAS, "reactivar.png") });
esperar(await visible(p.getByText("1 proceso reactivado.")), "reactivar");
await p.goto(`${BASE}/app/procesos`);
await p.getByLabel("Seleccionar todos los de esta página").check();
await p.getByRole("button", { name: "Eliminar" }).click();
esperar(await visible(p.getByText("2 procesos eliminados.")), "eliminar varios (admin, con confirmación)");
await nav.close();
if (fallas) {
  console.log(`\n${fallas} prueba(s) fallaron`);
  process.exit(1);
}
console.log("\nTODAS LAS PRUEBAS DE REPORTES PASARON");
