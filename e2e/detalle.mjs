// Prueba de punta a punta del detalle de un proceso.
// Requiere Supabase local + CPNU falso (npm run cpnu:falso) + app con CPNU_BASE_URL.
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const BASE = process.argv[2] ?? "http://localhost:3000";
// Para revisar la base de datos directamente (Supabase local, llaves de desarrollo en .env.local)
const env = Object.fromEntries(
  (await import("node:fs")).readFileSync(".env.local", "utf8").split("\n").filter((l) => l.includes("=")).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)])
);
async function avisosDe(email) {
  const r = await fetch(
    `${env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/notificaciones?select=leida,usuarios!inner(email),actuaciones(actuacion)&usuarios.email=eq.${encodeURIComponent(email)}`,
    { headers: { apikey: env.SUPABASE_SERVICE_ROLE_KEY, Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}` } }
  );
  return r.json();
}
// "Consultar ahora" ignora clics a menos de 1 minuto de la consulta anterior: aquí se simula que ya pasó
async function pasarUnosMinutos(urlProceso) {
  const id = urlProceso.split("?")[0].split("/").pop();
  const r = await fetch(`${env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/procesos?id=eq.${id}`, {
    method: "PATCH",
    headers: { apikey: env.SUPABASE_SERVICE_ROLE_KEY, Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ ultima_consulta: new Date(Date.now() - 5 * 60_000).toISOString() }),
  });
  if (!r.ok) throw new Error(`No se pudo simular el paso del tiempo: ${r.status}`);
}
const CPNU = process.env.CPNU_FALSO ?? "http://127.0.0.1:4448";
const CAPTURAS = process.env.CAPTURAS ?? os.tmpdir();
const t = Date.now().toString(36);
const RADICADO = "11001310300120200012300";
let fallas = 0;
const esperar = (cond, msg) => {
  console.log(cond ? "  ok " : "  FALLÓ", msg);
  if (!cond) fallas++;
};
const visible = (loc, timeout = 15000) => loc.waitFor({ timeout }).then(() => true, () => false);

const navegador = await chromium.launch();
const ctx = await navegador.newContext({ viewport: { width: 1280, height: 900 } });
const p = await ctx.newPage();
p.on("dialog", (d) => d.accept());

await p.goto(`${BASE}/registro`);
await p.fill("#nombre", "Mario Detalle");
await p.fill("#bufete", `Bufete Detalle ${t}`);
await p.fill("#email", `mario.${t}@prueba.co`);
await p.fill("#password", "ClaveSegura123");
await p.check("input[name=acepto]");
await p.click("button[type=submit]");
await p.waitForURL(/\/app$/);

await p.goto(`${BASE}/app/procesos/nuevo`);
await p.fill("#radicado", RADICADO);
await p.getByRole("button", { name: "Registrar proceso" }).click();
await p.waitForURL(/\/app\/procesos\/[0-9a-f-]+/, { timeout: 60000 });
const urlProceso = p.url().split("?")[0];

esperar(await visible(p.getByText("Juzgado 001 Civil del Circuito de Bogotá").first()), "muestra el despacho en formato legible");
esperar(await visible(p.getByText("Demandante", { exact: true })), "separa las partes por rol");
esperar(await visible(p.getByText("11001-31-03-001-2020-00123-00")), "radicado legible con guiones");
esperar(!(await p.getByText("Nueva", { exact: true }).isVisible()), "la carga inicial no marca actuaciones como nuevas");

// El juzgado publica algo nuevo y el abogado consulta ahora
const hoy = new Date().toISOString().slice(0, 10);
await fetch(`${CPNU}/__agregar?radicado=${RADICADO}&actuacion=Auto%20Admite%20Demanda%20${t}&anotacion=se%20admite&fecha=${hoy}`, { method: "POST" });
await pasarUnosMinutos(urlProceso);
await p.getByRole("button", { name: "Consultar ahora" }).click();
esperar(await visible(p.getByText(`Auto Admite Demanda ${t}`)), "Consultar ahora trae la actuación nueva");
esperar(await visible(p.getByText("Nueva", { exact: true })), "la actuación nueva se resalta");
esperar(await visible(p.getByText("1 nueva", { exact: true })), "contador de nuevas en singular");
await p.screenshot({ path: path.join(CAPTURAS, "detalle-desktop.png"), fullPage: true });

// El aviso se crea para el responsable (Mario) y queda leído al abrir el proceso
await p.waitForTimeout(1500);
const avisos = await avisosDe(`mario.${t}@prueba.co`);
esperar(avisos.length === 1 && avisos[0].actuaciones?.actuacion === `Auto Admite Demanda ${t}`, "se crea 1 aviso para el responsable");
esperar(avisos[0]?.leida === true, "abrir el proceso marca sus avisos como leídos");

// Notas
await p.goto(urlProceso);
await p.fill("textarea[name=texto]", "Llamar al cliente el lunes");
await p.getByRole("button", { name: "Agregar nota" }).click();
esperar(await visible(p.getByText("Llamar al cliente el lunes")), "agrega nota interna");
await p.getByRole("button", { name: "Borrar nota" }).click();
await p.waitForTimeout(1000);
esperar(!(await p.getByText("Llamar al cliente el lunes").isVisible()), "borra la nota");

// Alias y responsable
await p.fill("#alias", "Ejecutivo Banco");
await p.locator("form").filter({ has: p.locator("#alias") }).getByRole("button", { name: "Guardar" }).click();
esperar(await visible(p.getByRole("heading", { name: "Ejecutivo Banco" })), "cambia el alias");

// Rama caída al consultar
await fetch(`${CPNU}/__caida?status=502&veces=3`, { method: "POST" });
await pasarUnosMinutos(urlProceso);
await p.getByRole("button", { name: "Consultar ahora" }).click();
esperar(await visible(p.getByText("No consultado.")), "si la Rama falla, muestra 'No consultado' sin borrar datos");
esperar(await visible(p.getByText(`Auto Admite Demanda ${t}`)), "las actuaciones previas siguen ahí");

// Archivar
await p.getByRole("button", { name: "Archivar" }).click();
esperar(await visible(p.getByText("Archivado", { exact: true })), "archiva el proceso");
await p.goto(`${BASE}/app/procesos`);
esperar(await visible(p.getByText("Aún no tienes procesos registrados.")), "el archivado no aparece en la lista");

// Eliminar (admin)
await p.goto(urlProceso);
await p.getByRole("button", { name: "Eliminar" }).click();
await p.waitForURL(/\/app\/procesos$/);
esperar(true, "el admin elimina el proceso (con confirmación)");

const movil = await (await navegador.newContext({ viewport: { width: 390, height: 844 }, storageState: await ctx.storageState() })).newPage();
await movil.goto(`${BASE}/app/procesos/nuevo`);
await movil.fill("#radicado", "05001310300820190045000");
await movil.getByRole("button", { name: "Registrar proceso" }).click();
await movil.waitForURL(/\/app\/procesos\/[0-9a-f-]+/, { timeout: 60000 });
await movil.screenshot({ path: path.join(CAPTURAS, "detalle-movil.png"), fullPage: false });
await movil.waitForTimeout(500);
esperar((await movil.evaluate(() => scrollY)) === 0, "tras registrar en el celular, la página abre arriba (se ve la confirmación)");
esperar(await movil.getByText(/Proceso registrado\. Encontramos 95 actuaciones/).isVisible(), "la confirmación queda a la vista");
esperar(/DEMANDANTE DE PRUEBA\s+contra\s+EMPRESA DE PRUEBA/.test(await movil.locator("[data-prueba=partes-resumen]").innerText()), "el encabezado dice quién demanda a quién");
const atajos = movil.getByRole("navigation", { name: "Secciones del proceso" });
esperar(await visible(atajos), "en el celular hay atajos a las secciones (la columna lateral queda abajo)");
await atajos.getByRole("link", { name: "Partes" }).click();
await movil.waitForTimeout(400);
const cajaPartes = await movil.locator("#partes").boundingBox();
esperar(cajaPartes && cajaPartes.y < 300, "el atajo Partes lleva directo a las partes sin bajar 40 actuaciones");
await atajos.getByRole("link", { name: /Notas/ }).click().catch(() => {});
esperar(movil.url().endsWith("#notas"), "el atajo Notas lleva a las notas internas");
esperar(await visible(movil.getByText("Ver las 55 actuaciones anteriores")), "muestra 40 y ofrece ver las anteriores");
await movil.getByText("Ver las 55 actuaciones anteriores").click();
await movil.waitForURL(/todas=1/);
esperar(await visible(movil.getByText("anotación de prueba 1", { exact: true })), "Ver todas muestra hasta la primera actuación");

await navegador.close();
if (fallas) {
  console.log(`\n${fallas} prueba(s) fallaron`);
  process.exit(1);
}
console.log("\nTODAS LAS PRUEBAS DEL DETALLE PASARON");
