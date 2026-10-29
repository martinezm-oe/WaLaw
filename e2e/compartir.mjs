// Prueba: "Compartir con el cliente" arma el mensaje (sin alias ni notas internas) para WhatsApp o copiar.
// Requiere Supabase local + app corriendo (ver scripts/probar-todo.sh).
import fs from "node:fs";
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
let fallas = 0;
const visible = (loc, timeout = 10_000) => loc.waitFor({ timeout }).then(() => true, () => false);
const esperar = (cond, msg) => {
  console.log(cond ? "  ok " : "  FALLÓ", msg);
  if (!cond) fallas++;
};

const t = Date.now().toString(36);
const email = `compartir.${t}@prueba.co`;
const u = await (
  await fetch(`${SB}/auth/v1/admin/users`, {
    method: "POST",
    headers: H,
    body: JSON.stringify({ email, password: "ClaveSegura123", email_confirm: true, user_metadata: { nombre: "Clara Compartir", bufete: `Bufete Compartir ${t}` } }),
  })
).json();
const [pf] = await rest(`usuarios?id=eq.${u.id}&select=organizacion_id`);
const org = pf.organizacion_id;
// Sin el recorrido de bienvenida (lo prueba e2e/bienvenida.mjs)
await rest(`usuarios?id=eq.${u.id}`, { method: "PATCH", body: JSON.stringify({ bienvenida_vista_en: new Date().toISOString() }) });
const [proc] = await rest("procesos", {
  method: "POST",
  body: JSON.stringify({
    organizacion_id: org,
    radicado: "11001310300120200012300",
    alias: "Cliente moroso - cobrar honorarios",
    despacho: "JUZGADO 001 CIVIL DEL CIRCUITO DE BOGOTÁ",
    partes: "Demandante/accionante: BANCO ANDINO S.A. | Demandado/indiciado/causante: COMERCIALIZADORA DEL NORTE",
    estado_consulta: "ok",
    ultima_consulta: new Date().toISOString(),
  }),
});
await rest("actuaciones", {
  method: "POST",
  headers: { Prefer: "return=minimal" },
  body: JSON.stringify([
    { organizacion_id: org, proceso_id: proc.id, fecha: "2026-10-28", actuacion: "Auto que libra mandamiento de pago", anotacion: "Se libra mandamiento", hash: `c-${t}-1` },
    { organizacion_id: org, proceso_id: proc.id, fecha: "2026-10-20", actuacion: "Fijación estado", anotacion: null, hash: `c-${t}-2` },
  ]),
});
await rest("notas", { method: "POST", body: JSON.stringify({ organizacion_id: org, proceso_id: proc.id, texto: "Nota secreta del bufete" }) });

const nav = await chromium.launch();
const ctx = await nav.newContext({ viewport: { width: 390, height: 844 }, permissions: ["clipboard-read", "clipboard-write"] });
const p = await ctx.newPage();
await p.goto(`${BASE}/ingresar`);
await p.fill("#email", email);
await p.fill("#password", "ClaveSegura123");
await p.click("button[type=submit]");
await p.waitForURL(/\/app$/);
await p.goto(`${BASE}/app/procesos/${proc.id}`);
await p.getByRole("button", { name: "Compartir con el cliente" }).click();
await p.locator("#mensaje-cliente").waitFor();
const texto = await p.locator("#mensaje-cliente").inputValue();
esperar(texto.includes("BANCO ANDINO S.A. contra COMERCIALIZADORA DEL NORTE"), "el mensaje presenta el proceso por sus partes");
esperar(texto.includes("Auto que libra mandamiento de pago"), "incluye las últimas actuaciones");
esperar(!texto.includes("Cliente moroso") && !texto.includes("Nota secreta"), "no incluye el nombre interno ni las notas del bufete");
const href = await p.getByRole("link", { name: "Enviar por WhatsApp" }).getAttribute("href");
esperar(href?.startsWith("https://wa.me/?text=") && decodeURIComponent(href.split("text=")[1]).includes("Últimas actuaciones"), "el botón de WhatsApp lleva el mensaje");
await p.locator("#mensaje-cliente").fill("Mensaje editado por el abogado");
const href2 = await p.getByRole("link", { name: "Enviar por WhatsApp" }).getAttribute("href");
esperar(decodeURIComponent(href2.split("text=")[1]) === "Mensaje editado por el abogado", "el abogado puede editar el mensaje antes de enviarlo");
await p.getByRole("button", { name: "Copiar" }).click();
esperar(await visible(p.getByRole("button", { name: "Copiado" })), "copiar confirma que se copió");
esperar((await p.evaluate(() => navigator.clipboard.readText())) === "Mensaje editado por el abogado", "y el texto queda en el portapapeles");
esperar((await p.evaluate(() => document.documentElement.scrollWidth)) <= 390, "en el celular no se desborda");

await nav.close();
await fetch(`${SB}/auth/v1/admin/users/${u.id}`, { method: "DELETE", headers: H });
await rest(`organizaciones?id=eq.${org}`, { method: "DELETE" });
if (fallas) {
  console.log(`\n${fallas} prueba(s) fallaron`);
  process.exit(1);
}
console.log("\nTODAS LAS PRUEBAS DE COMPARTIR PASARON");
