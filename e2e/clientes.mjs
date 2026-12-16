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

// Prueba: Clientes (ficha, procesos del cliente, mensajes por WhatsApp, aislamiento entre bufetes).
const t = Date.now().toString(36);
const crear = async (email, nombre, bufete) => {
  const u = await (
    await fetch(`${SB}/auth/v1/admin/users`, {
      method: "POST",
      headers: H,
      body: JSON.stringify({ email, password: "ClaveSegura123", email_confirm: true, user_metadata: { nombre, bufete } }),
    })
  ).json();
  await rest(`usuarios?id=eq.${u.id}`, { method: "PATCH", body: JSON.stringify({ bienvenida_vista_en: new Date().toISOString() }) });
  const [pf] = await rest(`usuarios?id=eq.${u.id}&select=organizacion_id`);
  return pf.organizacion_id;
};
const email = `clientes.${t}@prueba.co`;
const org = await crear(email, "Carla Clientes", `Bufete Clientes ${t}`);
const otroEmail = `otro.cl.${t}@prueba.co`;
const otraOrg = await crear(otroEmail, "Otro Abogado", `Otro Bufete ${t}`);

const [proc] = await rest("procesos", {
  method: "POST",
  body: JSON.stringify({
    organizacion_id: org,
    radicado: "11001310300120200012300",
    alias: "Alias interno secreto",
    despacho: "JUZGADO 001 CIVIL DEL CIRCUITO DE BOGOTÁ",
    partes: "Demandante/accionante: BANCO ANDINO S.A. | Demandado/indiciado/causante: COMERCIALIZADORA DEL NORTE",
    estado_consulta: "ok",
  }),
});
await rest("actuaciones", {
  method: "POST",
  headers: { Prefer: "return=minimal" },
  body: JSON.stringify([{ organizacion_id: org, proceso_id: proc.id, fecha: "2026-10-28", actuacion: "Auto que libra mandamiento de pago", hash: `cl-${t}-1` }]),
});

const nav = await chromium.launch();
async function entrar(correo) {
  const ctx = await nav.newContext({ viewport: { width: 390, height: 844 } });
  const p = await ctx.newPage();
  await p.goto(`${BASE}/ingresar`);
  await p.fill("#email", correo);
  await p.fill("#password", "ClaveSegura123");
  await p.click("button[type=submit]");
  await p.waitForURL(/\/app$/);
  return p;
}
const p = await entrar(email);

// Crear un cliente
await p.goto(`${BASE}/app/clientes`);
esperar(await visible(p.getByText("Aún no tienes clientes")), "sin clientes muestra cómo empezar");
await p.getByRole("link", { name: "Nuevo cliente" }).click();
await p.locator("#cl-nombre").waitFor();
await p.fill("#cl-nombre", "María Pérez Gómez");
await p.fill("#cl-telefono", "abc");
await p.getByRole("button", { name: "Crear cliente" }).click();
esperar(await visible(p.getByText("Escribe un teléfono válido")), "un teléfono inválido se rechaza con un mensaje claro");
await p.fill("#cl-telefono", "300 123 4567");
await p.fill("#cl-documento", "52.123.456");
await p.fill("#cl-email", "maria@correo.co");
await p.getByRole("button", { name: "Crear cliente" }).click();
await p.waitForURL(/\/app\/clientes\/[0-9a-f-]{36}$/);
const idCliente = p.url().split("/").pop();
esperar(await visible(p.getByRole("heading", { name: "María Pérez Gómez" })), "abre la ficha del cliente nuevo");
esperar(await visible(p.getByText("Todavía no tiene procesos ligados.")), "aún sin procesos");

// Ligar el proceso desde la ficha
await p.selectOption("#ligar-proceso", proc.id);
await p.getByRole("button", { name: "Ligar proceso" }).click();
esperar(await visible(p.getByText("Última: ")), "el proceso aparece con su última actuación");
const [ligado] = await rest(`procesos?id=eq.${proc.id}&select=cliente_id`);
esperar(ligado.cliente_id === idCliente, "el proceso quedó ligado al cliente");

// Mensaje por WhatsApp: estado de sus procesos, sin datos internos
const texto = await p.locator("#cl-mensaje").inputValue();
esperar(texto.includes("Buen día, María") && texto.includes("Auto que libra mandamiento de pago"), "el mensaje cuenta cómo van sus procesos");
esperar(!texto.includes("Alias interno secreto"), "el mensaje no incluye el alias interno");
const enlace = await p.getByRole("link", { name: "Enviar por WhatsApp" }).getAttribute("href");
esperar(enlace?.startsWith("https://wa.me/573001234567?text="), "el enlace abre el chat del celular con indicativo 57");
await p.selectOption("#cl-plantilla", "documentos");
esperar((await p.locator("#cl-mensaje").inputValue()).includes("necesitamos los siguientes documentos"), "se puede cambiar de plantilla");
esperar(await visible(p.getByRole("link", { name: /RUES/ })), "accesos a portales oficiales");

// Editar datos
await p.fill("#cl-notas", "Prefiere que lo llamen en la tarde");
await p.getByRole("button", { name: "Guardar cambios" }).click();
esperar(await visible(p.getByText("Cambios guardados.")), "guarda cambios");

// Desde el proceso se ve y cambia el cliente
await p.goto(`${BASE}/app/procesos/${proc.id}`);
esperar((await p.locator("#cliente").inputValue()) === idCliente, "el proceso muestra su cliente");
esperar(await visible(p.getByRole("link", { name: "Ver ficha del cliente" })), "enlace a la ficha desde el proceso");

// Lista y búsqueda
await p.goto(`${BASE}/app/clientes?q=52.123`);
esperar(await visible(p.getByRole("link", { name: /María Pérez Gómez/ })), "la búsqueda encuentra por cédula");
esperar(await visible(p.getByText("1 proceso", { exact: true })), "la lista cuenta sus procesos");
await p.goto(`${BASE}/app/clientes?q=nadie-asi`);
esperar(await visible(p.getByText("Ningún cliente coincide")), "búsqueda sin resultados");

// Otro bufete no lo ve ni puede ligarle procesos
const po = await entrar(otroEmail);
await po.goto(`${BASE}/app/clientes/${idCliente}`);
esperar(await visible(po.getByRole("heading", { name: "Esta página no existe" })), "otro bufete no ve la ficha");
const [procOtro] = await rest("procesos", { method: "POST", body: JSON.stringify({ organizacion_id: otraOrg, radicado: "05001310300820190045000" }) });
const r = await fetch(`${SB}/rest/v1/procesos?id=eq.${procOtro.id}`, { method: "PATCH", headers: H, body: JSON.stringify({ cliente_id: idCliente }) });
esperar(!r.ok, "la base de datos impide ligar un cliente de otro bufete");

// Eliminar: el proceso se conserva sin cliente
p.on("dialog", (d) => d.accept());
await p.goto(`${BASE}/app/clientes/${idCliente}`);
await p.getByRole("button", { name: "Eliminar cliente" }).click();
await p.waitForURL(/\/app\/clientes$/);
const [despues] = await rest(`procesos?id=eq.${proc.id}&select=id,cliente_id`);
esperar(despues && despues.cliente_id === null, "al eliminar el cliente el proceso sigue, sin cliente");

await nav.close();
if (fallas) {
  console.log(`\n${fallas} prueba(s) fallaron`);
  process.exit(1);
}
console.log("\nTODAS LAS PRUEBAS DE CLIENTES PASARON");
