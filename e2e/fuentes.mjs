// Prueba de punta a punta: varias fuentes por proceso (Publicaciones Procesales).
// Requiere Supabase local + fuentes falsas (npm run cpnu:falso: CPNU 4448, Resend 4449, Publicaciones 4450)
// + app con CPNU_BASE_URL y PUBLICACIONES_BASE_URL apuntando a ellas y PUBLICACIONES_CACHE_SEGUNDOS=0
// (npm run build && npm start).
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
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
  const r = await fetch(`${SB}/rest/v1/${ruta}`, { ...init, headers: { ...H, ...(init.headers ?? {}) } });
  const t = await r.text();
  if (!r.ok) throw new Error(`${ruta}: ${r.status} ${t}`);
  return t ? JSON.parse(t) : null;
};
const PUBS = process.env.PUBLICACIONES_FALSO ?? "http://127.0.0.1:4450";
const CAPTURAS = process.env.CAPTURAS ?? os.tmpdir();
const RADICADO = "05001310300820190045000";
const t = Date.now().toString(36);
let fallas = 0;
const esperar = (cond, msg) => {
  console.log(cond ? "  ok " : "  FALLÓ", msg);
  if (!cond) fallas++;
};
const visible = (loc, timeout = 15000) => loc.waitFor({ timeout }).then(() => true, () => false);
// "Consultar ahora" ignora clics a menos de 1 minuto de la consulta anterior: se simula que ya pasó
const pasarUnosMinutos = (id) =>
  rest(`procesos?id=eq.${id}`, { method: "PATCH", body: JSON.stringify({ ultima_consulta: new Date(Date.now() - 5 * 60_000).toISOString() }) });

const navegador = await chromium.launch();
const ctx = await navegador.newContext({ viewport: { width: 1280, height: 900 } });
const p = await ctx.newPage();

await p.goto(`${BASE}/registro`);
await p.fill("#nombre", "Fabiola Fuentes");
await p.fill("#bufete", `Bufete Fuentes ${t}`);
await p.fill("#email", `fabiola.${t}@prueba.co`);
await p.fill("#password", "ClaveSegura123");
await p.check("input[name=acepto]");
await p.click("button[type=submit]");
await p.waitForURL(/\/app$/);

await p.goto(`${BASE}/app/procesos/nuevo`);
await p.fill("#radicado", RADICADO);
await p.getByRole("button", { name: "Registrar proceso" }).click();
await p.waitForURL(/\/app\/procesos\/[0-9a-f-]+/, { timeout: 60000 });
const id = p.url().split("?")[0].split("/").pop();

console.log("Detalle: fuentes vigiladas");
esperar(await visible(p.getByText("Fuentes vigiladas", { exact: true })), "el detalle muestra las fuentes del proceso");
esperar(await visible(p.getByText("Fuente principal · siempre activa")), "la principal (CPNU) aparece siempre activa");
const interruptor = p.getByRole("switch", { name: /Publicaciones procesales/ });
esperar((await interruptor.getAttribute("aria-checked")) === "false", "Publicaciones procesales empieza inactiva");

await interruptor.click();
await p.waitForFunction(() => document.querySelector('[role="switch"]')?.getAttribute("aria-checked") === "true", null, { timeout: 30000 });
esperar(true, "al activarla queda activa");
esperar(await visible(p.getByText(/^Revisada /)), "muestra cuándo se revisó");
esperar(await visible(p.getByText("Auto fija fecha audiencia")), "trae los documentos recientes del proceso");
esperar(!(await p.getByText("Auto admite", { exact: true }).isVisible()), "no trae documentos de otros procesos del mismo despacho");
const enlace = p.getByRole("link", { name: /Abrir documento/ }).first();
esperar((await enlace.getAttribute("href"))?.startsWith("https://publicacionesprocesales.ramajudicial.gov.co/c/document_library/get_file?uuid="), "enlace al documento público de la Rama");
esperar((await enlace.getAttribute("target")) === "_blank" && (await enlace.getAttribute("rel"))?.includes("noopener"), "el enlace abre en otra pestaña de forma segura");
esperar(!(await p.getByText("Nueva", { exact: true }).isVisible()), "la primera revisión no marca documentos como nuevos");
esperar((await rest(`notificaciones?proceso_id=eq.${id}&select=id`)).length === 0, "la primera revisión no genera avisos");

console.log("Documento nuevo publicado");
const hoy = new Date().toLocaleDateString("en-CA", { timeZone: "America/Bogota" });
await fetch(`${PUBS}/__publicar?despacho=050013103008&fecha=${hoy}&nombre=${encodeURIComponent(`2019-00450 Sentencia ${t}.pdf`)}`, { method: "POST" });
await pasarUnosMinutos(id);
await p.getByRole("button", { name: "Consultar ahora" }).click();
const nueva = await visible(p.getByText(new RegExp(`Sentencia ${t}`, "i")), 30000);
esperar(nueva, "Consultar ahora trae el documento nuevo de Publicaciones");
esperar(await visible(p.getByText("Nueva", { exact: true })), "y lo marca como nuevo");
await p.waitForTimeout(1000);
const avisos = await rest(`notificaciones?proceso_id=eq.${id}&select=id,actuacion:actuaciones(actuacion,origen)`);
esperar(avisos.length === 1 && avisos[0].actuacion.origen === "publicaciones", "crea un aviso para el responsable");
await p.screenshot({ path: path.join(CAPTURAS, "fuentes-detalle.png"), fullPage: true });

console.log("Portal de Publicaciones caído");
await fetch(`${PUBS}/__caida?status=503`, { method: "POST" });
await pasarUnosMinutos(id);
await p.getByRole("button", { name: "Consultar ahora" }).click();
const caida = await visible(p.getByText(/No se pudo revisar:/), 40000);
await fetch(`${PUBS}/__caida?status=0`, { method: "POST" });
esperar(caida, "si Publicaciones falla, lo dice en la tarjeta de fuentes");
esperar(!(await p.getByText("No consultado.", { exact: false }).isVisible()), "el proceso NO queda 'no consultado' (la principal respondió)");
esperar(await p.getByText(new RegExp(`Sentencia ${t}`, "i")).isVisible(), "lo ya encontrado se conserva");

console.log("Desactivar");
await p.getByRole("switch", { name: /Publicaciones procesales/ }).click();
await p.waitForFunction(() => document.querySelector('[role="switch"]')?.getAttribute("aria-checked") === "false", null, { timeout: 15000 });
esperar(true, "se puede desactivar");
esperar((await rest(`proceso_fuentes?proceso_id=eq.${id}&select=activa`))[0].activa === false, "queda desactivada en la base de datos");

console.log("Acción masiva");
await p.goto(`${BASE}/app/procesos`);
await p.locator('input[name="ids"]:visible').first().check();
await p.getByLabel("Publicaciones procesales").selectOption("publicaciones-activar");
await p.getByRole("button", { name: "Aplicar" }).click();
esperar(await visible(p.getByText(/Publicaciones procesales activada en 1 proceso/)), "activa la fuente en los seleccionados");
esperar((await rest(`proceso_fuentes?proceso_id=eq.${id}&select=activa`))[0].activa === true, "y queda activa en la base de datos");

console.log("Robot (madrugada)");
await fetch(`${PUBS}/__publicar?despacho=050013103008&fecha=${hoy}&nombre=${encodeURIComponent(`2019-00450 Auto Robot ${t}.pdf`)}`, { method: "POST" });
await rest(`proceso_fuentes?proceso_id=eq.${id}`, { method: "PATCH", body: JSON.stringify({ ultimo_intento: null }) });
await fetch(`${BASE}/api/cron/robot?eslabon=0`, { headers: { authorization: `Bearer ${env.CRON_SECRET}` } });
let delRobot = [];
for (let i = 0; i < 60 && delRobot.length === 0; i++) {
  await new Promise((r) => setTimeout(r, 2000));
  delRobot = await rest(`actuaciones?proceso_id=eq.${id}&actuacion=ilike.*robot%20${t}*&select=es_nueva,origen`);
}
esperar(delRobot.length === 1 && delRobot[0].es_nueva && delRobot[0].origen === "publicaciones", "el robot revisa Publicaciones después de la CPNU y guarda lo nuevo");
// Dejar que la cadena del robot termine (si no, se cruzaría con la prueba del robot que corre después)
for (let i = 0; i < 60; i++) {
  if ((await rest("robot_ejecuciones?nota=eq.dia_cerrado&select=id")).length > 0) break;
  await new Promise((r) => setTimeout(r, 1000));
}

console.log("Monitor de consultas");
await p.goto(`${BASE}/app/consultas`);
esperar(await visible(p.getByText("Publicaciones procesales", { exact: true })), "el monitor cuenta las consultas a Publicaciones");

console.log("Celular");
const cel = await navegador.newContext({ viewport: { width: 390, height: 844 }, storageState: await ctx.storageState() });
const pc = await cel.newPage();
await pc.goto(`${BASE}/app/procesos/${id}`);
await visible(pc.getByText("Fuentes vigiladas", { exact: true }));
const desborda = await pc.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
esperar(!desborda, "sin scroll horizontal a 390 px");
await pc.screenshot({ path: path.join(CAPTURAS, "fuentes-movil.png"), fullPage: true });

await navegador.close();
console.log(fallas === 0 ? "\nTODO OK" : `\n${fallas} FALLAS`);
process.exit(fallas === 0 ? 0 : 1);
