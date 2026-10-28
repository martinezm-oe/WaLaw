// Prueba de punta a punta de "¿Cuáles me faltan?" (verificar radicados sin registrarlos).
// Requiere: Supabase local + CPNU falso + app con CPNU_BASE_URL apuntando al falso:
//   npx tsx tests/servidor-cpnu-falso.ts &
//   CPNU_BASE_URL=http://127.0.0.1:4448 npm start
//   node e2e/verificar.mjs
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const BASE = process.argv[2] ?? "http://localhost:3000";
const CAPTURAS = process.env.CAPTURAS ?? os.tmpdir();
const t = Date.now().toString(36);
let fallas = 0;
const esperar = (cond, msg) => {
  console.log(cond ? "  ok " : "  FALLÓ", msg);
  if (!cond) fallas++;
};
const visible = (loc, timeout = 15000) => loc.waitFor({ timeout }).then(() => true, () => false);

const VIGILADO = "11001310300220260000300";
const ARCHIVADO = "11001310300220260000400";
const FALTA_1 = "11001310300220260000500";
const FALTA_2 = "11001310300220260000600";

const navegador = await chromium.launch();

async function bufeteNuevo(nombre) {
  const p = await (await navegador.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  await p.goto(`${BASE}/registro`);
  await p.fill("#nombre", nombre);
  await p.fill("#bufete", `Bufete ${nombre} ${t}`);
  await p.fill("#email", `${nombre.toLowerCase().replace(/\W/g, "")}.${t}@prueba.co`);
  await p.fill("#password", "ClaveSegura123");
  await p.check("input[name=acepto]");
  await p.click("button[type=submit]");
  await p.waitForURL(/\/app$/);
  return p;
}

async function registrar(p, radicado) {
  await p.goto(`${BASE}/app/procesos/nuevo`);
  await p.fill("#radicado", radicado);
  await p.getByRole("button", { name: "Registrar proceso" }).click();
  await p.waitForURL(/\/app\/procesos\/[0-9a-f-]+\?nuevo=1/, { timeout: 60000 });
}

const p = await bufeteNuevo("Camila Verifica");
await registrar(p, VIGILADO);
await registrar(p, ARCHIVADO);
await p.getByRole("button", { name: "Archivar" }).click();
await visible(p.getByRole("button", { name: "Reactivar vigilancia" }));

// Entrada desde la lista de procesos
await p.goto(`${BASE}/app/procesos`);
await p.getByRole("link", { name: "¿Cuáles me faltan?" }).click();
await p.waitForURL(/\/app\/procesos\/verificar$/);
esperar(await visible(p.getByRole("heading", { name: "¿Cuáles me faltan?" })), "abre desde la lista de procesos");

const verificar = p.getByRole("button", { name: "Verificar" });
esperar(await verificar.isDisabled(), "sin radicados no deja verificar");

const lista = [VIGILADO, "11001-31-03-002-2026-00004-00", `${FALTA_1} ${FALTA_2}`, "999", VIGILADO].join("\n");
await p.fill("#radicados", lista);
await verificar.click();
esperar(await visible(p.getByText(/Te faltan\s*2 procesos por registrar\s*de 4 radicados verificados/)), "dice cuántos faltan");
esperar(await visible(p.getByText("1 radicado venía repetido")), "informa el repetido");
const chip = (nombre) => p.getByRole("button", { name: new RegExp(`^${nombre} \\(`) });
esperar((await chip("No registrados").innerText()).includes("(2)"), "filtro No registrados (2)");
esperar((await chip("Ya vigilados").innerText()).includes("(1)"), "filtro Ya vigilados (1)");
esperar((await chip("Archivados").innerText()).includes("(1)"), "filtro Archivados (1)");
esperar((await chip("Inválidos").innerText()).includes("(1)"), "filtro Inválidos (1)");
esperar(await visible(p.getByText("Archivado (sin vigilancia)")), "distingue los archivados");
esperar(await visible(p.getByText(/Tiene 3 dígitos/)), "explica el inválido");
await p.screenshot({ path: path.join(CAPTURAS, "verificar-resultado.png"), fullPage: true });

await chip("No registrados").click();
const items = p.locator("ul.divide-y > li");
esperar((await items.count()) === 2, "el filtro muestra solo los 2 que faltan");
esperar((await items.allInnerTexts()).every((x) => x.includes("No registrado")), "los 2 dicen No registrado");

// Ya vigilado enlaza a su detalle
await chip("Ya vigilados").click();
esperar((await p.getByRole("link", { name: "11001-31-03-002-2026-00003-00" }).count()) === 1, "el vigilado enlaza a su proceso");

const ancho = await p.evaluate(() => document.documentElement.scrollWidth);
esperar(ancho <= 390, `sin scroll horizontal en celular (${ancho}px)`);

// No registró nada solo por verificar
await p.goto(`${BASE}/app/procesos`);
esperar(await visible(p.getByText("1 proceso vigilado")), "verificar no registra nada");

// Registrar los que faltan → asistente con los radicados ya cargados
await p.goto(`${BASE}/app/procesos/verificar`);
await p.fill("#radicados", lista);
await p.getByRole("button", { name: "Verificar" }).click();
await p.getByRole("button", { name: "Registrar los que faltan" }).click();
esperar((await p.inputValue("#radicados")) === `${FALTA_1}\n${FALTA_2}`, "el asistente trae solo los que faltan");
await p.getByRole("button", { name: "Revisar radicados" }).click();
await p.getByRole("button", { name: /Registrar y buscar 2 procesos/ }).click();
esperar(await visible(p.getByText("Carga terminada"), 60000), "los registra y los busca");
esperar((await p.locator("dl > div").filter({ hasText: "Encontrados y vigilados" }).locator("dd").innerText()) === "2", "2 encontrados");

// Volver a verificar: ya no falta ninguno
await p.goto(`${BASE}/app/procesos/verificar`);
await p.fill("#radicados", `${VIGILADO}\n${FALTA_1}\n${FALTA_2}`);
await p.getByRole("button", { name: "Verificar" }).click();
esperar(await visible(p.getByText("No te falta ninguno:")), "después de registrar ya no falta ninguno");

// Otro bufete no ve los procesos de este (RLS)
const otro = await bufeteNuevo("Otro Bufete");
await otro.goto(`${BASE}/app/procesos/verificar`);
await otro.fill("#radicados", VIGILADO);
await otro.getByRole("button", { name: "Verificar" }).click();
esperar(await visible(otro.getByText(/Te falta\s*1 proceso por registrar/)), "otro bufete no ve los procesos ajenos");

await navegador.close();
console.log(fallas === 0 ? "\n¿Cuáles me faltan?: TODO OK" : `\n${fallas} FALLAS`);
process.exit(fallas ? 1 : 0);
