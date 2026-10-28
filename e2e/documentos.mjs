// Prueba de punta a punta: documentos de las actuaciones (expediente digital de la CPNU).
// Requiere Supabase local + fuentes falsas (npm run cpnu:falso: CPNU 4448) + app con CPNU_BASE_URL
// apuntando a él (npm run build && npm start).
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const BASE = process.argv[2] ?? "http://localhost:3000";
const CPNU = process.env.CPNU_FALSO ?? "http://127.0.0.1:4448";
const env = Object.fromEntries(
  fs.readFileSync(".env.local", "utf8").split("\n").filter((l) => l.includes("=")).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)])
);
const SB = env.NEXT_PUBLIC_SUPABASE_URL;
const H = { apikey: env.SUPABASE_SERVICE_ROLE_KEY, Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`, "Content-Type": "application/json" };
const rest = async (ruta, init = {}) => {
  const r = await fetch(`${SB}/rest/v1/${ruta}`, { ...init, headers: { ...H, ...(init.headers ?? {}) } });
  const t = await r.text();
  if (!r.ok) throw new Error(`${ruta}: ${r.status} ${t}`);
  return t ? JSON.parse(t) : null;
};
const CAPTURAS = process.env.CAPTURAS ?? os.tmpdir();
const RADICADO = "05001310300820190045000";
const t = Date.now().toString(36);
let fallas = 0;
const esperar = (cond, msg) => {
  console.log(cond ? "  ok " : "  FALLÓ", msg);
  if (!cond) fallas++;
};
const visible = (loc, timeout = 15000) => loc.waitFor({ timeout }).then(() => true, () => false);

async function registrarBufete(pagina, nombre) {
  await pagina.goto(`${BASE}/registro`);
  await pagina.fill("#nombre", nombre);
  await pagina.fill("#bufete", `Bufete ${nombre} ${t}`);
  await pagina.fill("#email", `${nombre.split(" ")[0].toLowerCase()}.${t}@prueba.co`);
  await pagina.fill("#password", "ClaveSegura123");
  await pagina.check("input[name=acepto]");
  await pagina.click("button[type=submit]");
  await pagina.waitForURL(/\/app$/);
}

const navegador = await chromium.launch();
const ctx = await navegador.newContext({ viewport: { width: 1280, height: 900 } });
const p = await ctx.newPage();
await registrarBufete(p, "Dora Documentos");

await p.goto(`${BASE}/app/procesos/nuevo`);
await p.fill("#radicado", RADICADO);
await p.getByRole("button", { name: "Registrar proceso" }).click();
await p.waitForURL(/\/app\/procesos\/[0-9a-f-]+/, { timeout: 60000 });
const procesoId = p.url().split("?")[0].split("/").pop();
const acts = await rest(`actuaciones?proceso_id=eq.${procesoId}&select=id,id_fuente,con_documentos,fecha&order=fecha.desc`);
const conDocs = acts.filter((a) => a.con_documentos);
const sinDocs = acts.filter((a) => !a.con_documentos);

console.log("Línea de tiempo");
const botones = p.getByRole("button", { name: "Ver documentos" });
esperar(await visible(botones.first()), "las actuaciones con documentos muestran «Ver documentos»");
const visibles = await botones.count();
esperar(visibles > 0 && visibles <= Math.min(40, conDocs.length), `solo las que tienen documentos (${visibles} botones)`);
esperar(acts[0].con_documentos && conDocs.length > 0 && sinDocs.length > 0, "datos de prueba: hay actuaciones con y sin documentos");
const llamadasAntes = (await rest(`consultas_log?proceso_id=eq.${procesoId}&select=id`)).length;

console.log("Abrir la lista de documentos");
const primera = p.locator("ol > li").first();
await primera.getByRole("button", { name: "Ver documentos" }).click();
esperar((await primera.getByRole("button", { name: "Ocultar documentos" }).getAttribute("aria-expanded")) === "true", "el botón queda expandido (accesible)");
esperar(await visible(primera.getByText("01AUTO.pdf", { exact: true })), "muestra el nombre del primer documento");
esperar(await visible(primera.getByText("02OFICIO PRUEBA.pdf", { exact: true })), "muestra el segundo, con nombre legible");
esperar(await visible(primera.getByText(/PDF · cargado el 21/).first()), "muestra tipo y fecha de carga");
esperar(!(await primera.getByText(/KB/).isVisible()), "no muestra el tamaño poco confiable de la Rama");
esperar(await visible(primera.getByText("Walaw no guarda copias")), "aclara que son documentos oficiales sin copia");
const enlace = primera.getByRole("link", { name: /Descargar/ }).first();
const href = await enlace.getAttribute("href");
esperar(href === `${CPNU}/Descarga/Documento/${acts[0].id_fuente * 10 + 1}`, "enlace oficial de descarga del documento");
esperar((await enlace.getAttribute("target")) === "_blank" && (await enlace.getAttribute("rel"))?.includes("noopener"), "abre en otra pestaña de forma segura");
const pdf = await fetch(href);
esperar(pdf.ok && pdf.headers.get("content-type") === "application/pdf", "el enlace entrega el PDF");
await p.screenshot({ path: path.join(CAPTURAS, "documentos-escritorio.png") });

await primera.getByRole("button", { name: "Ocultar documentos" }).click();
esperar(!(await primera.getByText("01AUTO.pdf", { exact: true }).isVisible()), "«Ocultar documentos» cierra la lista");
esperar(
  (await rest(`consultas_log?proceso_id=eq.${procesoId}&select=id`)).length === llamadasAntes,
  "ver documentos no cuenta como consulta del proceso ni cambia su estado"
);

console.log("Actuación sin documentos públicos");
// Actuaciones con documentos, en el orden de la pantalla (el botón dice "Ver" u "Ocultar")
const conBoton = p.locator("ol > li").filter({ has: p.getByRole("button", { name: /(Ver|Ocultar) documentos/ }) });
const segunda = conBoton.nth(1);
const idSegunda = conDocs[1].id_fuente;
await fetch(`${CPNU}/__documentos?id=${idSegunda}`, { method: "POST" });
await segunda.getByRole("button", { name: "Ver documentos" }).click();
esperar(await visible(segunda.getByText("La Rama Judicial no tiene documentos públicos para esta actuación.")), "lo dice en vez de mostrar una lista vacía");

console.log("La Rama Judicial caída");
const tercera = conBoton.nth(2);
await fetch(`${CPNU}/__caida?status=502&veces=2`, { method: "POST" });
await tercera.getByRole("button", { name: "Ver documentos" }).click();
esperar(await visible(tercera.getByText(/La Rama Judicial no respondió en este momento/)), "explica que la Rama no respondió");
esperar(!(await tercera.getByText("01AUTO.pdf", { exact: true }).isVisible()), "no inventa documentos");
await tercera.getByRole("button", { name: "Intentar de nuevo" }).click();
esperar(await visible(tercera.getByText("01AUTO.pdf", { exact: true })), "«Intentar de nuevo» trae la lista cuando la Rama vuelve");

console.log("Seguridad");
const r401 = await fetch(`${BASE}/api/actuaciones/${acts[0].id}/documentos`);
esperar(r401.status === 401, "sin sesión no se puede pedir la lista");
const r400 = await p.request.get(`${BASE}/api/actuaciones/no-es-un-id/documentos`);
esperar(r400.status() === 400, "identificador inválido → 400");
const sinDocsResp = await p.request.get(`${BASE}/api/actuaciones/${sinDocs[0].id}/documentos`);
esperar(sinDocsResp.ok() && (await sinDocsResp.json()).documentos.length === 0, "una actuación sin documentos no consulta a la Rama");

const otroCtx = await navegador.newContext();
const otra = await otroCtx.newPage();
await registrarBufete(otra, "Olga Otrobufete");
const ajena = await otra.request.get(`${BASE}/api/actuaciones/${acts[0].id}/documentos`);
esperar(ajena.status() === 404, "otro bufete no puede ver los documentos de este proceso");
await otroCtx.close();

console.log("Celular");
const movil = await navegador.newContext({ viewport: { width: 390, height: 844 }, storageState: await ctx.storageState() });
const m = await movil.newPage();
await m.goto(`${BASE}/app/procesos/${procesoId}`);
const pm = m.locator("ol > li").first();
await pm.getByRole("button", { name: "Ver documentos" }).click();
esperar(await visible(pm.getByText("01AUTO.pdf", { exact: true })), "en el celular también se ven");
const desborde = await m.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
esperar(desborde <= 0, "sin scroll horizontal a 390 px");
await m.screenshot({ path: path.join(CAPTURAS, "documentos-celular.png") });
await movil.close();

console.log("Prueba vencida");
const [{ organizacion_id }] = await rest(`procesos?id=eq.${procesoId}&select=organizacion_id`);
await rest(`organizaciones?id=eq.${organizacion_id}`, {
  method: "PATCH",
  body: JSON.stringify({ fecha_fin_prueba: new Date(Date.now() - 86_400_000).toISOString() }),
});
const vencida = await p.request.get(`${BASE}/api/actuaciones/${conDocs[3].id}/documentos`);
esperar(vencida.status() === 403, "con la prueba vencida no consulta documentos a la Rama (403)");
await p.goto(`${BASE}/app/procesos/${procesoId}`);
const cuarta = conBoton.nth(3);
await cuarta.getByRole("button", { name: "Ver documentos" }).click();
esperar(await visible(cuarta.getByText(/Tu prueba o suscripción venció/)), "y lo explica en pantalla");

await navegador.close();
console.log(fallas === 0 ? "\nTODO OK" : `\n${fallas} FALLAS`);
process.exit(fallas === 0 ? 0 : 1);
