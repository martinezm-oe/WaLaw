// Prueba: el admin elimina el bufete con todos sus datos (derecho de supresión, Ley 1581).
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
const esperar = (cond, msg) => {
  console.log(cond ? "  ok " : "  FALLÓ", msg);
  if (!cond) fallas++;
};
const visible = (loc, timeout = 15_000) => loc.waitFor({ timeout }).then(() => true, () => false);
const crearAuth = async (email, meta) =>
  (await (await fetch(`${SB}/auth/v1/admin/users`, { method: "POST", headers: H, body: JSON.stringify({ email, password: "ClaveSegura123", email_confirm: true, user_metadata: meta }) })).json());
const existeUsuario = async (id) => (await fetch(`${SB}/auth/v1/admin/users/${id}`, { headers: H })).status === 200;

const t = Date.now().toString(36);
const bufete = `Bufete Para Borrar ${t}`;
const admin = await crearAuth(`borrar.${t}@prueba.co`, { nombre: "Admin Borrar", bufete });
const [pf] = await rest(`usuarios?id=eq.${admin.id}&select=organizacion_id`);
const org = pf.organizacion_id;
// Una abogada del mismo bufete (por invitación) y un proceso con nota
const [inv] = await rest("invitaciones", { method: "POST", body: JSON.stringify({ organizacion_id: org, email: `abogada.${t}@prueba.co` }) });
const abogada = await crearAuth(`abogada.${t}@prueba.co`, { nombre: "Abogada", invitacion: inv.token });
const [proc] = await rest("procesos", { method: "POST", body: JSON.stringify({ organizacion_id: org, radicado: "11001310300120200012300" }) });
await rest("notas", { method: "POST", body: JSON.stringify({ organizacion_id: org, proceso_id: proc.id, texto: "Nota de prueba" }) });

const nav = await chromium.launch();
async function entrar(email) {
  const p = await (await nav.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  await p.goto(`${BASE}/ingresar`);
  await p.fill("#email", email);
  await p.fill("#password", "ClaveSegura123");
  await p.click("button[type=submit]");
  await p.waitForURL(/\/app$/);
  return p;
}

// La abogada no puede eliminar el bufete
const pa = await entrar(`abogada.${t}@prueba.co`);
await pa.goto(`${BASE}/app/ajustes`);
esperar(!(await pa.getByRole("heading", { name: "Eliminar el bufete" }).isVisible()), "una abogada no ve la opción de eliminar el bufete");

// El admin sí, escribiendo el nombre exacto
const p = await entrar(`borrar.${t}@prueba.co`);
await p.goto(`${BASE}/app/ajustes`);
const boton = p.getByRole("button", { name: "Eliminar el bufete y todos sus datos" });
esperar(await boton.isDisabled(), "el botón está bloqueado hasta escribir el nombre");
esperar((await p.locator("label[for=confirmacion]").evaluate((e) => getComputedStyle(e).display)) === "block", "«Para confirmar, escribe …» se lee como una frase (no en dos columnas)");
await p.fill("#confirmacion", "otro nombre");
esperar(await boton.isDisabled(), "con un nombre distinto sigue bloqueado");
await p.fill("#confirmacion", bufete.toUpperCase());
esperar(await boton.isEnabled(), "con el nombre del bufete se habilita (sin importar mayúsculas)");
await boton.click();
await p.waitForURL(/\/ingresar\?eliminado=1/, { timeout: 20_000 });
esperar(await visible(p.getByText("La cuenta del bufete y todos sus datos se eliminaron.")), "confirma que se eliminó");

esperar((await rest(`organizaciones?id=eq.${org}&select=id`)).length === 0, "el bufete ya no existe");
esperar((await rest(`procesos?organizacion_id=eq.${org}&select=id`)).length === 0, "sus procesos se borraron");
esperar((await rest(`notas?organizacion_id=eq.${org}&select=id`)).length === 0, "sus notas se borraron");
esperar(!(await existeUsuario(admin.id)) && !(await existeUsuario(abogada.id)), "las cuentas de todo el equipo se borraron");

// Enlace vencido: ahora se explica
await p.goto(`${BASE}/ingresar?error=enlace`);
esperar(await visible(p.getByText("Ese enlace ya no sirve")), "un enlace vencido muestra una explicación clara");

await nav.close();
if (fallas) {
  console.log(`\n${fallas} prueba(s) fallaron`);
  process.exit(1);
}
console.log("\nTODAS LAS PRUEBAS DE ELIMINAR EL BUFETE PASARON");
