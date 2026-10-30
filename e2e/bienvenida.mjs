// Prueba de punta a punta: recorrido de bienvenida y "¿Te llamamos?" (con el Panel del dueño).
// Requiere Supabase local + app corriendo con CORREOS_DUENOS=dueno.walaw@prueba.co (en .env.local).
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
  const r = await fetch(`${SB}/rest/v1/${ruta}`, { ...init, headers: { ...H, Prefer: "return=representation", ...(init.headers ?? {}) } });
  const t = await r.text();
  if (!r.ok) throw new Error(`${ruta}: ${r.status} ${t}`);
  return t ? JSON.parse(t) : null;
};
const CAPTURAS = process.env.CAPTURAS ?? os.tmpdir();
const t = Date.now().toString(36);
let fallas = 0;
const esperar = (cond, msg) => {
  console.log(cond ? "  ok " : "  FALLÓ", msg);
  if (!cond) fallas++;
};
const visible = (loc, timeout = 10_000) => loc.waitFor({ timeout }).then(() => true, () => false);
const oculto = (loc, timeout = 10_000) => loc.waitFor({ state: "hidden", timeout }).then(() => true, () => false);

const nav = await chromium.launch();
const ctx = await nav.newContext({ viewport: { width: 1280, height: 900 } });
const p = await ctx.newPage();
const email = `bienvenida.${t}@prueba.co`;
await p.goto(`${BASE}/registro`);
await p.fill("#nombre", "Beatriz Bienvenida");
await p.fill("#bufete", `Bufete Bienvenida ${t}`);
await p.fill("#email", email);
await p.fill("#password", "ClaveSegura123");
await p.check("input[name=acepto]");
await p.click("button[type=submit]");
await p.waitForURL(/\/app$/);
const [yo] = await rest(`usuarios?email=eq.${encodeURIComponent(email)}&select=id,organizacion_id,bienvenida_vista_en`);

console.log("Recorrido la primera vez");
const dialogo = p.getByRole("dialog", { name: "Te damos la bienvenida a Walaw" });
esperar(await visible(dialogo), "al entrar por primera vez aparece la bienvenida");
esperar(await visible(p.getByText("Paso 1 de 5")), "dice en qué paso va");
esperar(await visible(p.getByText(/Walaw los busca de inmediato en la Rama Judicial, los revisa cada\s+madrugada y cada tarde/)), "Inicio vacío: busca de inmediato y revisa madrugada y tarde");
esperar(await p.evaluate(() => document.activeElement?.getAttribute("role") === "dialog"), "el foco queda en la burbuja (teclado y lectores de pantalla)");
await p.getByRole("button", { name: "Siguiente" }).click();
esperar(await visible(p.getByRole("dialog", { name: "1. Registra tus procesos" })), "paso 2: registrar procesos");
const hueco = await p.locator("[data-recorrido-abierto] > div").first().boundingBox();
const menu = await p.locator('aside [data-recorrido="/app/procesos"]').boundingBox();
esperar(
  hueco && menu && Math.abs(hueco.x + 4 - menu.x) < 2 && Math.abs(hueco.y + 4 - menu.y) < 2,
  "resalta «Procesos» en el menú"
);
const burbuja = await p.getByRole("dialog").boundingBox();
esperar(burbuja && menu && burbuja.x >= menu.x + menu.width, "la burbuja queda al lado del menú, sin taparlo");
await p.screenshot({ path: path.join(CAPTURAS, "bienvenida-escritorio.png") });
await p.keyboard.press("ArrowRight");
esperar(await visible(p.getByRole("dialog", { name: "2. Revisa tus avisos" })), "con la flecha → avanza (avisos)");
await p.getByRole("button", { name: "Anterior" }).click();
esperar(await visible(p.getByRole("dialog", { name: "1. Registra tus procesos" })), "«Anterior» vuelve un paso");
await p.getByRole("button", { name: "Siguiente" }).click();
await p.getByRole("button", { name: "Siguiente" }).click();
esperar(await visible(p.getByRole("dialog", { name: "3. Descarga reportes" })), "paso 4: reportes");
await p.getByRole("button", { name: "Siguiente" }).click();
esperar(await visible(p.getByRole("dialog", { name: "¿Te ayudamos a empezar?" })), "último paso: ayuda");
esperar(await visible(p.getByRole("link", { name: "Quiero que me llamen" })), "ofrece «Quiero que me llamen»");
await p.getByRole("button", { name: "Empezar" }).click();
esperar(await oculto(p.getByRole("dialog")), "«Empezar» cierra el recorrido");
const [visto] = await rest(`usuarios?id=eq.${yo.id}&select=bienvenida_vista_en`);
esperar(yo.bienvenida_vista_en === null && visto.bienvenida_vista_en !== null, "queda guardado que ya lo vio");
await p.reload();
await p.waitForTimeout(1000);
esperar(!(await p.getByRole("dialog").isVisible()), "al volver a entrar no se repite");

console.log("Volver a verlo desde Ayuda");
await p.goto(`${BASE}/app/ayuda`);
await p.getByRole("link", { name: "Ver otra vez el recorrido de bienvenida" }).click();
esperar(await visible(p.getByRole("dialog", { name: "Te damos la bienvenida a Walaw" })), "desde Ayuda se puede ver otra vez");
await p.keyboard.press("Escape");
esperar(await oculto(p.getByRole("dialog")), "Esc lo cierra");
await p.waitForURL(/\/app$/);
esperar(true, "y la dirección vuelve a /app");

console.log("Saltar el recorrido (otra persona)");
const ctx2 = await nav.newContext({ viewport: { width: 390, height: 844 } });
const m = await ctx2.newPage();
await m.goto(`${BASE}/registro`);
await m.fill("#nombre", "Samuel Salta");
await m.fill("#bufete", `Bufete Salta ${t}`);
await m.fill("#email", `salta.${t}@prueba.co`);
await m.fill("#password", "ClaveSegura123");
await m.check("input[name=acepto]");
await m.click("button[type=submit]");
await m.waitForURL(/\/app$/);
esperar(await visible(m.getByRole("dialog", { name: "Te damos la bienvenida a Walaw" })), "en el celular también aparece");
await m.getByRole("button", { name: "Siguiente" }).click();
const hm = await m.locator("[data-recorrido-abierto] > div").first().boundingBox();
const mm = await m.locator('nav [data-recorrido="/app/procesos"]').last().boundingBox();
esperar(hm && mm && Math.abs(hm.y + 4 - mm.y) < 2, "en el celular resalta «Procesos» en el menú de abajo");
const bm = await m.getByRole("dialog").boundingBox();
esperar(bm && mm && bm.y + bm.height <= mm.y && bm.x >= 0 && bm.x + bm.width <= 390, "la burbuja queda encima del menú y dentro de la pantalla");
await m.screenshot({ path: path.join(CAPTURAS, "bienvenida-celular.png") });
await m.getByRole("button", { name: "Anterior" }).click();
await m.getByRole("button", { name: "Saltar", exact: true }).click();
esperar(await oculto(m.getByRole("dialog")), "«Saltar» lo cierra");
await m.reload();
await m.waitForTimeout(1000);
esperar(!(await m.getByRole("dialog").isVisible()), "saltado tampoco se repite");
await ctx2.close();

console.log("¿Te llamamos?");
await p.goto(`${BASE}/app/ayuda#llamada`);
esperar(await visible(p.getByRole("heading", { name: "¿Te llamamos?" })), "Ayuda tiene «¿Te llamamos?»");
await p.fill("#ll-telefono", "abc");
await p.getByRole("button", { name: "Pedir que me llamen" }).click();
esperar(await visible(p.getByText(/Escribe un número de celular o teléfono válido/)), "rechaza un teléfono inválido");
await p.fill("#ll-telefono", "300 123 4567");
await p.selectOption("#ll-horario", "tarde");
await p.fill("#ll-motivo", `Quiero cargar 300 procesos ${t}`);
await p.getByRole("button", { name: "Pedir que me llamen" }).click();
esperar(await visible(p.getByText("Listo. Te llamaremos al 300 123 4567.")), "confirma con el número");
esperar(await visible(p.getByText(/en la tarde/)), "y el horario elegido");
const [sol] = await rest(`solicitudes_llamada?usuario_id=eq.${yo.id}&select=*`);
esperar(sol && sol.telefono === "300 123 4567" && sol.horario === "tarde" && sol.email === email && sol.organizacion_id === yo.organizacion_id, "queda guardada con sus datos y su bufete");
await p.reload();
esperar(await visible(p.getByText(/Ya nos pediste una llamada el/)), "al volver, recuerda que ya la pidió");

console.log("Panel del dueño");
async function crearDueno() {
  const correo = "dueno.walaw@prueba.co";
  const lista = await (await fetch(`${SB}/auth/v1/admin/users?per_page=1000`, { headers: H })).json();
  if (!lista.users.find((u) => u.email === correo)) {
    await fetch(`${SB}/auth/v1/admin/users`, {
      method: "POST",
      headers: H,
      body: JSON.stringify({ email: correo, password: "ClaveSegura123", email_confirm: true, user_metadata: { nombre: "Walaw Dueño", bufete: "Walaw Dueño" } }),
    });
  }
  return correo;
}
const correoDueno = await crearDueno();
const pd = await (await nav.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
await pd.goto(`${BASE}/ingresar`);
await pd.fill("#email", correoDueno);
await pd.fill("#password", "ClaveSegura123");
await pd.click("button[type=submit]");
await pd.waitForURL(/\/app$/);
if (await visible(pd.getByRole("dialog"), 3000)) await pd.keyboard.press("Escape");
await pd.goto(`${BASE}/app/dueno`);
const fila = pd.locator("li").filter({ hasText: `Quiero cargar 300 procesos ${t}` });
esperar(await visible(fila), "el dueño ve la solicitud de llamada");
esperar(await visible(fila.getByText(`Bufete Bienvenida ${t}`)), "con el nombre del bufete");
esperar((await fila.getByRole("link", { name: "300 123 4567" }).getAttribute("href")) === "tel:3001234567", "el teléfono se puede marcar con un toque");
await fila.getByRole("button", { name: "Marcar atendida" }).click();
esperar(await visible(fila.getByRole("button", { name: "Volver a pendiente" })), "la puede marcar como atendida");
const [atendida] = await rest(`solicitudes_llamada?id=eq.${sol.id}&select=atendida_en`);
esperar(atendida.atendida_en !== null, "y queda guardado");

const cliente = await p.request.get(`${BASE}/app/dueno`);
esperar(cliente.status() === 404, "un cliente no puede ver el panel con las llamadas");
await p.reload();
esperar(!(await p.getByText(/Ya nos pediste una llamada el/).isVisible()), "atendida, ya no se le recuerda al abogado");

await nav.close();
console.log(fallas === 0 ? "\nTODO OK" : `\n${fallas} FALLAS`);
process.exit(fallas === 0 ? 0 : 1);
