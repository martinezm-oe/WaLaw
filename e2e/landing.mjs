// Prueba de la página pública, planes y solicitud de demo.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const BASE = process.argv[2] ?? "http://localhost:3000";
const CAPTURAS = process.env.CAPTURAS ?? os.tmpdir();
const env = Object.fromEntries(
  fs.readFileSync(".env.local", "utf8").split("\n").filter((l) => l.includes("=")).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)])
);
const t = Date.now().toString(36);
let fallas = 0;
const esperar = (cond, msg) => {
  console.log(cond ? "  ok " : "  FALLÓ", msg);
  if (!cond) fallas++;
};
const visible = (loc, timeout = 10000) => loc.waitFor({ timeout }).then(() => true, () => false);

const nav = await chromium.launch();
const m = await (await nav.newContext({ viewport: { width: 390, height: 844 } })).newPage();
await m.goto(BASE);
esperar(await visible(m.getByRole("heading", { name: /antes de las 8:00/ })), "propuesta de valor en el título");
esperar((await m.evaluate(() => document.documentElement.scrollWidth)) <= 390, "sin desplazamiento horizontal en celular");
await m.screenshot({ path: path.join(CAPTURAS, "landing-movil.png"), fullPage: true });
await m.getByText("¿Qué pasa si la página de la Rama Judicial está caída?").click();
esperar(await visible(m.getByText(/reintenta varias veces/)), "preguntas frecuentes se despliegan");

// Solicitud de demo
await m.fill("#d-nombre", "Julián Demo");
await m.fill("#d-email", `julian.${t}@firma.co`);
await m.fill("#d-bufete", "Firma Demo");
await m.fill("#d-procesos", "250");
await m.getByRole("button", { name: "Solicitar demo" }).click();
esperar(await visible(m.getByText("¡Gracias! Te contactaremos pronto.")), "la solicitud de demo se envía");
const r = await fetch(`${env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/solicitudes_demo?email=eq.julian.${t}@firma.co&select=nombre,procesos_aprox`, {
  headers: { apikey: env.SUPABASE_SERVICE_ROLE_KEY, Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}` },
});
const guardada = await r.json();
esperar(guardada[0]?.nombre === "Julián Demo" && guardada[0]?.procesos_aprox === 250, "queda guardada en la base de datos");
const anon = await fetch(`${env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/solicitudes_demo?select=email`, {
  headers: { apikey: env.NEXT_PUBLIC_SUPABASE_ANON_KEY },
});
esperar((await anon.json()).length === 0, "un visitante NO puede leer las solicitudes de otros");

// Planes
const d = await (await nav.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
await d.goto(`${BASE}/planes`);
esperar(await visible(d.getByText("Recomendado")), "planes con el recomendado destacado");
const mensual = await d.locator("text=/\\$\\s?349\\.000/").count();
esperar(mensual > 0, "precio mensual del Profesional");
await d.getByRole("radio", { name: /Anual/ }).click();
esperar(await visible(d.getByText(/al mes · 2 meses gratis/).first()), "al elegir anual muestra el total al año y los meses gratis");
await d.screenshot({ path: path.join(CAPTURAS, "planes.png"), fullPage: true });
await d.goto(BASE);
await d.screenshot({ path: path.join(CAPTURAS, "landing-desktop.png"), fullPage: false });

// El manifest abre la app del abogado
const manifest = await (await fetch(`${BASE}/manifest.webmanifest`)).json();
esperar(manifest.start_url === "/app" && manifest.display === "standalone", "la app instalada abre directo en /app");
await nav.close();
if (fallas) {
  console.log(`\n${fallas} prueba(s) fallaron`);
  process.exit(1);
}
console.log("\nTODAS LAS PRUEBAS DE LA PÁGINA PÚBLICA PASARON");
