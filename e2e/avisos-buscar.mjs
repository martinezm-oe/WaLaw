// Prueba de punta a punta del buscador y los grupos Hoy / Ayer / Anteriores en Avisos.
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
  return { id: u.id, email, org: pf.organizacion_id };
}

async function aviso(u, proceso, actuacion, anotacion, haceDias, leida = false) {
  const [a] = await rest("actuaciones", {
    method: "POST",
    body: JSON.stringify({ organizacion_id: u.org, proceso_id: proceso, fecha: new Date(Date.now() - haceDias * DIA).toISOString().slice(0, 10), actuacion, anotacion, hash: `${t}-${Math.random()}`, es_nueva: true }),
  });
  await rest("notificaciones", {
    method: "POST",
    body: JSON.stringify({ organizacion_id: u.org, usuario_id: u.id, proceso_id: proceso, actuacion_id: a.id, leida, creada_en: new Date(Date.now() - haceDias * DIA).toISOString() }),
  });
}

const sofia = await crearUsuario("sofia");
const [pA] = await rest("procesos", {
  method: "POST",
  body: JSON.stringify({ organizacion_id: sofia.org, radicado: "05001310300820190045000", alias: "Pertenencia Envigado", responsable_id: sofia.id, despacho: "JUZGADO 008 CIVIL DEL CIRCUITO DE MEDELLÍN", partes: "Demandante: MARÍA LÓPEZ | Demandado: CONSTRUCTORA ANDINA S.A.S." }),
});
const [pB] = await rest("procesos", {
  method: "POST",
  body: JSON.stringify({ organizacion_id: sofia.org, radicado: "11001310300120200012300", alias: "Ejecutivo Banco Sur", responsable_id: sofia.id, despacho: "JUZGADO 001 CIVIL DEL CIRCUITO DE BOGOTÁ", partes: "Demandante: BANCO SUR | Demandado: PEDRO RAMÍREZ" }),
});
const ANOTACION_LARGA = "Se admite la demanda de pertenencia y se ordena notificar a los demandados; se fija fecha para audiencia inicial el 18 de noviembre a las 9:00 a. m.";
await aviso(sofia, pA.id, "Auto Admite Demanda", ANOTACION_LARGA, 0);
await aviso(sofia, pB.id, "Fijación Estado", "Auto que ordena seguir adelante la ejecución", 0, true);
await aviso(sofia, pB.id, "Auto Decreta Medidas Cautelares", "Embargo de cuentas", 1);
await aviso(sofia, pA.id, "Recepción Memorial", "Memorial de la parte demandada", 6, true);

// Otro bufete con un aviso que contiene la misma palabra: no debe aparecer
const otro = await crearUsuario("otro");
const [pO] = await rest("procesos", { method: "POST", body: JSON.stringify({ organizacion_id: otro.org, radicado: "76001400300520210033400", alias: "Embargo ajeno", responsable_id: otro.id }) });
await aviso(otro, pO.id, "Auto Decreta Embargo", "Embargo de otro bufete", 0);

const nav = await chromium.launch();
const p = await (await nav.newContext({ viewport: { width: 390, height: 844 } })).newPage();
await p.goto(`${BASE}/ingresar`);
await p.fill("#email", sofia.email);
await p.fill("#password", "ClaveSegura123");
await p.click("button[type=submit]");
await p.waitForURL(/\/app$/);

await p.goto(`${BASE}/app/notificaciones`);
const grupos = await p.locator("main section h2").allInnerTexts();
esperar(JSON.stringify(grupos.map((g) => g.toUpperCase())) === JSON.stringify(["HOY", "AYER", "ANTERIORES"]), `grupos Hoy / Ayer / Anteriores (${grupos.join(", ")})`);
esperar(await p.getByText(/aviso del \d/).isVisible(), "en Anteriores se ve la fecha del aviso");
const items = p.locator("main section li");
esperar((await items.count()) === 4, "4 avisos sin búsqueda");
await p.screenshot({ path: path.join(CAPTURAS, "avisos-grupos.png"), fullPage: true });

// La anotación es lo que el abogado necesita leer: se ve completa, sin cortarse en un renglón
const anotacion = p.locator("[data-prueba=anotacion-aviso]", { hasText: "9:00 a. m." });
const medidas = await anotacion.evaluate((el) => ({ sw: el.scrollWidth, cw: el.clientWidth, sh: el.scrollHeight, ch: el.clientHeight, alto: el.getBoundingClientRect().height, texto: el.innerText }));
esperar(medidas.texto.trim() === ANOTACION_LARGA, "la anotación larga se muestra con todo su texto");
esperar(medidas.sw <= medidas.cw && medidas.sh <= medidas.ch + 1, "la anotación no queda cortada (sin '…')");
esperar(medidas.alto > 30, `la anotación larga ocupa varios renglones en el celular (${Math.round(medidas.alto)} px)`);

const buscar = async (q) => {
  await p.fill("#q", q);
  await p.getByRole("button", { name: "Buscar" }).click();
  await p.waitForURL(new RegExp(`q=`));
  await p.waitForLoadState("networkidle");
  return items.count();
};

esperar((await buscar("embargo")) === 1, "busca por texto de la anotación (y no muestra avisos de otro bufete)");
esperar(await p.getByText("1 aviso para “embargo”").isVisible(), "dice cuántos coinciden");
esperar((await buscar("envigado")) === 2, "busca por alias del proceso");
esperar((await buscar("11001-31-03-001")) === 2, "busca por radicado con guiones");
esperar((await buscar("constructora andina")) === 2, "busca por nombre de una parte");
esperar((await buscar("juzgado 001")) === 2, "busca por despacho");
esperar((await buscar("memorial")) === 1, "busca por texto de la actuación");
esperar((await buscar("admite")) === 1, "otra palabra de la actuación");

// Búsqueda + Sin leer
await buscar("banco sur");
esperar((await items.count()) === 2, "banco sur: 2 avisos");
await p.getByRole("tab", { name: "Sin leer" }).click();
await p.waitForURL(/ver=sin-leer.*q=|q=.*ver=sin-leer/);
esperar((await items.count()) === 1, "Sin leer conserva la búsqueda (1 sin leer de Banco Sur)");
esperar((await p.inputValue("#q")) === "banco sur", "la caja conserva lo buscado");

// Sin resultados y caracteres raros no rompen la página
await p.goto(`${BASE}/app/notificaciones`);
await buscar("xyz-no-existe");
esperar(await p.getByText("Ningún aviso coincide con “xyz-no-existe”.").isVisible(), "mensaje amable sin resultados");
await buscar("a,b(c)*%");
esperar(await p.getByRole("heading", { name: "Avisos" }).isVisible(), "caracteres raros no rompen la búsqueda");
await p.getByRole("link", { name: "Quitar búsqueda" }).click();
await p.waitForURL(/\/app\/notificaciones$/);
esperar((await items.count()) === 4, "quitar búsqueda muestra todos");

const ancho = await p.evaluate(() => document.documentElement.scrollWidth);
esperar(ancho <= 390, `sin scroll horizontal en celular (${ancho}px)`);

await nav.close();
console.log(fallas === 0 ? "\nBuscador de avisos: TODO OK" : `\n${fallas} FALLAS`);
process.exit(fallas ? 1 : 0);
