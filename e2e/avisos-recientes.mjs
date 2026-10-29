// Avisos vacíos (bufete recién creado): muestra lo más reciente de sus procesos, sin hacerlo pasar por aviso.
// Requiere Supabase local + app corriendo (npm start). Crea los avisos directamente en la base.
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
const SB = env.NEXT_PUBLIC_SUPABASE_URL;
const H = { apikey: env.SUPABASE_SERVICE_ROLE_KEY, Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`, "Content-Type": "application/json" };
const rest = async (ruta, init = {}) => {
  const r = await fetch(`${SB}/rest/v1/${ruta}`, { ...init, headers: { ...H, Prefer: "return=representation", ...(init.headers ?? {}) } });
  const t = await r.text();
  if (!r.ok) throw new Error(`${ruta}: ${r.status} ${t}`);
  return t ? JSON.parse(t) : null;
};
const t = Date.now().toString(36);
let fallas = 0;
const esperar = (cond, msg) => {
  console.log(cond ? "  ok " : "  FALLÓ", msg);
  if (!cond) fallas++;
};
const DIA = 86_400_000;

async function crearUsuario(etiqueta) {
  const email = `${etiqueta}.${t}@prueba.co`;
  const u = await (
    await fetch(`${SB}/auth/v1/admin/users`, {
      method: "POST",
      headers: H,
      body: JSON.stringify({ email, password: "ClaveSegura123", email_confirm: true, user_metadata: { nombre: `${etiqueta} Prueba`, bufete: `Bufete ${etiqueta} ${t}` } }),
    })
  ).json();
  const [pf] = await rest(`usuarios?id=eq.${u.id}&select=organizacion_id`);
  await rest(`usuarios?id=eq.${u.id}`, { method: "PATCH", body: JSON.stringify({ bienvenida_vista_en: new Date().toISOString() }) });
  return { id: u.id, email, org: pf.organizacion_id };
}


async function actuacion(u, proceso, nombre, haceDias) {
  await rest("actuaciones", {
    method: "POST",
    body: JSON.stringify({ organizacion_id: u.org, proceso_id: proceso, fecha: new Date(Date.now() - haceDias * DIA).toISOString().slice(0, 10), actuacion: nombre, anotacion: `Anotación de ${nombre}`, hash: `${t}-${Math.random()}`, es_nueva: false}),
  });
}

const ana = await crearUsuario("ana");
const proceso = (radicado, alias, extra = {}) =>
  rest("procesos", { method: "POST", body: JSON.stringify({ organizacion_id: ana.org, radicado, alias, responsable_id: ana.id, ...extra }) }).then((r) => r[0]);
const pA = await proceso("05001310300820190045000", "Pertenencia Envigado");
const pB = await proceso("11001310300120200012300", "Ejecutivo Banco Sur");
const pArch = await proceso("11001310300220260000100", "Proceso archivado", { archivado: true });
for (let i = 0; i < 6; i++) await actuacion(ana, pA.id, `Auto Pertenencia ${i}`, 20 + i);
for (let i = 0; i < 6; i++) await actuacion(ana, pB.id, `Fijación Banco ${i}`, 2 + i);
await actuacion(ana, pArch.id, "Actuación de un archivado", 0);

// Otro bufete con actuaciones más recientes: nunca deben verse
const otro = await crearUsuario("intruso");
const [pO] = await rest("procesos", { method: "POST", body: JSON.stringify({ organizacion_id: otro.org, radicado: "11001310300220260000200", alias: "Ajeno", responsable_id: otro.id }) });
await actuacion(otro, pO.id, "Actuación ajena", 0);

const nav = await chromium.launch();
const p = await (await nav.newContext({ viewport: { width: 390, height: 844 } })).newPage();
await p.goto(`${BASE}/ingresar`);
await p.fill("#email", ana.email);
await p.fill("#password", "ClaveSegura123");
await p.click("button[type=submit]");
await p.waitForURL(/\/app$/);

// Inicio sin cambios → enlace a lo más reciente
await p.getByRole("link", { name: "Ver lo más reciente en tus procesos" }).click();
await p.waitForURL(/\/app\/notificaciones$/);
esperar(await p.getByText("Aún no hay avisos.").isVisible(), "sigue diciendo que no hay avisos");
esperar(await p.getByText(/no genera avisos: solo lo nuevo/).isVisible(), "explica por qué no hay avisos de lo que ya tenían");
const seccion = p.locator("section[aria-labelledby=recientes]");
esperar(await seccion.getByRole("heading", { name: "Mientras tanto: lo más reciente en tus procesos" }).isVisible(), "muestra lo más reciente de sus procesos");
const items = seccion.locator("li");
esperar((await items.count()) === 8, `máximo 8 actuaciones (${await items.count()})`);
const textos = await items.allInnerTexts();
esperar(textos[0].includes("Fijación Banco 0") && textos[0].includes("Ejecutivo Banco Sur") && textos[0].includes("11001-31-03-001-2020-00123-00"), "la primera es la más reciente, con alias y radicado");
esperar(textos[7].includes("Auto Pertenencia 1"), "ordenadas por fecha del juzgado");
esperar(!textos.some((x) => x.includes("archivado")), "no muestra procesos archivados");
esperar(!textos.some((x) => x.includes("ajena")), "no muestra actuaciones de otro bufete");
esperar(await p.getByText("No son avisos nuevos.", { exact: false }).isVisible(), "aclara que no son avisos");
await p.screenshot({ path: path.join(CAPTURAS, "avisos-recientes.png"), fullPage: true });
await items.first().getByRole("link").click();
await p.waitForURL(new RegExp(`/app/procesos/${pB.id}`));
esperar(true, "tocar una actuación abre su proceso");

// Sin procesos a cargo → lo del bufete
await rest(`procesos?organizacion_id=eq.${ana.org}`, { method: "PATCH", body: JSON.stringify({ responsable_id: null }) });
await p.goto(`${BASE}/app/notificaciones`);
esperar(await p.getByRole("heading", { name: "Mientras tanto: lo más reciente en los procesos del bufete" }).isVisible(), "sin procesos a cargo muestra los del bufete");

// Con un aviso real, la sección desaparece
const [act] = await rest(`actuaciones?proceso_id=eq.${pA.id}&select=id&limit=1`);
await rest("notificaciones", { method: "POST", body: JSON.stringify({ organizacion_id: ana.org, usuario_id: ana.id, proceso_id: pA.id, actuacion_id: act.id }) });
await p.goto(`${BASE}/app/notificaciones`);
esperar((await p.locator("section[aria-labelledby=recientes]").count()) === 0, "con avisos ya no muestra la sección");

// Filtro "Sin leer" vacío no muestra la sección
await rest(`notificaciones?usuario_id=eq.${ana.id}`, { method: "PATCH", body: JSON.stringify({ leida: true }) });
await p.goto(`${BASE}/app/notificaciones?ver=sin-leer`);
esperar((await p.locator("section[aria-labelledby=recientes]").count()) === 0, "en Sin leer vacío no aparece");

const ancho = await p.evaluate(() => document.documentElement.scrollWidth);
esperar(ancho <= 390, `sin scroll horizontal en celular (${ancho}px)`);

await nav.close();
console.log(fallas === 0 ? "\nAvisos con lo más reciente: TODO OK" : `\n${fallas} FALLAS`);
process.exit(fallas ? 1 : 0);
