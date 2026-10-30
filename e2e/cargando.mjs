// Prueba: al tocar el menú o un proceso, la app muestra una barra de "cargando" mientras llega la página
// (en Vercel el servidor puede tardar 1–2 s y antes la pantalla no cambiaba).
// Requiere Supabase local + app corriendo. Simula un servidor lento demorando las respuestas de navegación.
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const BASE = process.argv[2] ?? "http://localhost:3000";
let fallas = 0;
const esperar = (cond, msg) => {
  console.log(cond ? "  ok " : "  FALLÓ", msg);
  if (!cond) fallas++;
};
const visible = (loc, timeout = 10_000) => loc.waitFor({ timeout }).then(() => true, () => false);
const t = Date.now().toString(36);

const navegador = await chromium.launch();
for (const ancho of [390, 1280]) {
  const p = await (await navegador.newContext({ viewport: { width: ancho, height: 844 } })).newPage();
  await p.goto(`${BASE}/registro`);
  await p.fill("#nombre", "Lucía Cargando");
  await p.fill("#bufete", `Bufete Cargando ${ancho} ${t}`);
  await p.fill("#email", `lucia.${ancho}.${t}@prueba.co`);
  await p.fill("#password", "ClaveSegura123");
  await p.check("input[name=acepto]");
  await p.click("button[type=submit]");
  await p.waitForURL(/\/app$/);
  // Salta el recorrido de bienvenida
  if (await visible(p.getByRole("dialog"), 5000)) await p.getByRole("button", { name: "Saltar", exact: true }).click();
  await p.getByRole("dialog").waitFor({ state: "detached", timeout: 5000 }).catch(() => {});

  // Servidor lento: cada navegación dentro de la app tarda 2,5 s en responder
  let lento = true;
  await p.route(/_rsc=/, async (ruta) => {
    // Solo la navegación es lenta; las precargas de Next (al ver un enlace) responden normal, como en la vida real
    if (lento && !ruta.request().headers()["next-router-prefetch"]) await new Promise((r) => setTimeout(r, 2500));
    await ruta.continue().catch(() => {});
  });

  const menu = ancho < 768 ? p.locator("nav.fixed") : p.locator("aside nav");
  for (const [etiqueta, titulo] of [["Procesos", "Procesos"], ["Avisos", /Avisos/], ["Ajustes", "Ajustes"], ["Equipo", /Equipo/]]) {
    await p.waitForLoadState("networkidle");
    await menu.getByRole("link", { name: etiqueta }).click();
    esperar(await visible(p.locator("[data-cargando]").first(), 1500), `${ancho}px: ${etiqueta} muestra la barra de "cargando" mientras el servidor responde`);
    esperar(await p.getByRole("navigation").first().isVisible(), `${ancho}px: el menú sigue a la vista mientras carga`);
    esperar(await visible(p.getByRole("heading", { name: titulo, level: 1 }), 15_000), `${ancho}px: luego llega ${etiqueta}`);
    esperar(await p.locator("[data-cargando]").count() === 0, `${ancho}px: "Cargando…" desaparece en ${etiqueta}`);
  }

  // De la lista al detalle de un proceso (otro nivel de la app)
  lento = false;
  await p.goto(`${BASE}/app/procesos/nuevo`);
  await p.fill("#radicado", "11001310300120200012300");
  await p.getByRole("button", { name: "Registrar proceso" }).click();
  await p.waitForURL(/\/app\/procesos\/[0-9a-f-]+\?nuevo=1/, { timeout: 60_000 });
  await p.goto(`${BASE}/app/procesos`);
  lento = true;
  await p.waitForLoadState("networkidle");
  await p.locator("a[href^='/app/procesos/']:visible").filter({ hasText: "11001-31-03-001-2020-00123-00" }).first().click();
  esperar(await visible(p.locator("[data-cargando]").first(), 1500), `${ancho}px: abrir un proceso muestra "Cargando…"`);
  await p.waitForURL(/\/app\/procesos\/[0-9a-f-]{36}$/, { timeout: 15_000 });
  esperar(await visible(p.getByText("Juzgado 001 Civil del Circuito de Bogotá").first(), 15_000), `${ancho}px: luego llega el detalle`);
  // Abrir una página desde cero no muestra la barra (solo aparece al navegar dentro de la app)
  lento = false;
  await p.goto(`${BASE}/app/procesos`);
  esperar((await p.locator("[data-cargando]").count()) === 0, `${ancho}px: al abrir una página desde cero no queda la barra`);
  await p.close();
}
await navegador.close();

if (fallas) {
  console.log(`\n${fallas} prueba(s) fallaron`);
  process.exit(1);
}
console.log("\nTodo bien: la app avisa que está cargando");
