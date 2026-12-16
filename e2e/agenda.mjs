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

// Prueba: Agenda (audiencias y citas con proceso, cliente y responsable; calendario .ics; aislamiento entre bufetes).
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
  return { org: pf.organizacion_id, id: u.id };
};
const email = `agenda.${t}@prueba.co`;
const { org } = await crear(email, "Andrea Agenda", `Bufete Agenda ${t}`);
const otroEmail = `otro.ag.${t}@prueba.co`;
await crear(otroEmail, "Otro Abogado", `Otro Bufete Agenda ${t}`);
const [proc] = await rest("procesos", {
  method: "POST",
  body: JSON.stringify({ organizacion_id: org, radicado: "11001310300120200012300", alias: "Ejecutivo Banco Andino", estado_consulta: "ok" }),
});
const [cli] = await rest("clientes", { method: "POST", body: JSON.stringify({ organizacion_id: org, nombre: "Pedro Cliente" }) });
await rest(`procesos?id=eq.${proc.id}`, { method: "PATCH", body: JSON.stringify({ cliente_id: cli.id }) });
// Un compromiso de otra persona (sin responsable) para probar «Solo los míos»
await rest("eventos", {
  method: "POST",
  body: JSON.stringify({ organizacion_id: org, tipo: "cita", titulo: "Reunión de socios", inicio: new Date(Date.now() + 3 * 86_400_000).toISOString() }),
});

const manana = new Date(Date.now() - 5 * 3_600_000 + 86_400_000).toISOString().slice(0, 10);

const nav = await chromium.launch();
async function entrar(correo) {
  const p = await (await nav.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  await p.goto(`${BASE}/ingresar`);
  await p.fill("#email", correo);
  await p.fill("#password", "ClaveSegura123");
  await p.click("button[type=submit]");
  await p.waitForURL(/\/app$/);
  return p;
}
const p = await entrar(email);

// Agendar desde el proceso: llega con proceso y cliente escogidos
await p.goto(`${BASE}/app/procesos/${proc.id}`);
esperar(await visible(p.getByText("Sin audiencias ni citas próximas.")), "el proceso aún no tiene agenda");
await p.getByRole("link", { name: "Agendar audiencia o cita" }).click();
await p.locator("#ev-titulo").waitFor();
esperar((await p.locator("#ev-proceso").inputValue()) === proc.id, "el formulario trae el proceso");
esperar((await p.locator("#ev-cliente").inputValue()) === cli.id, "y su cliente");
await p.fill("#ev-titulo", "Audiencia inicial");
await p.fill("#ev-fecha", manana);
await p.fill("#ev-hora", "09:30");
await p.fill("#ev-lugar", "Sala 3, Palacio de Justicia");
await p.getByRole("button", { name: "Agregar a la agenda" }).click();
await p.waitForURL(new RegExp(`/app/procesos/${proc.id}$`));
esperar(await visible(p.getByText("Audiencia inicial")), "vuelve al proceso y muestra la audiencia");
esperar(await visible(p.locator("#agenda").getByText("Mañana")), "agrupada en «Mañana»");
esperar(await visible(p.locator("#agenda").getByText("9:30 a. m.")), "con la hora de Colombia");
const [ev] = await rest(`eventos?organizacion_id=eq.${org}&titulo=eq.Audiencia%20inicial&select=*`);
esperar(ev && ev.inicio.startsWith(`${manana}T14:30:00`), "se guarda a las 9:30 a. m. de Colombia (14:30 UTC)");

// Agenda: lista, filtros y términos al lado
await p.goto(`${BASE}/app/agenda`);
esperar(await visible(p.getByText("Audiencia inicial")), "la agenda muestra la audiencia");
esperar(await visible(p.getByText("Reunión de socios")), "y lo del resto del bufete");
esperar(await visible(p.getByText("Sala 3, Palacio de Justicia")), "con el lugar");
esperar(await visible(p.getByRole("heading", { name: "Términos publicados" })), "al lado, los términos publicados");
await p.getByRole("link", { name: "Solo los míos" }).click();
await p.waitForURL(/mios=1/);
esperar(await visible(p.getByText("Audiencia inicial")), "«Solo los míos» muestra lo que tengo a cargo");
esperar(!(await p.getByText("Reunión de socios").isVisible()), "y oculta lo de otros");

// Inicio
await p.goto(`${BASE}/app`);
esperar(await visible(p.getByRole("heading", { name: "Próximos compromisos" })), "Inicio muestra los próximos compromisos");
esperar(await visible(p.getByText("Audiencia inicial")), "con la audiencia de mañana");

// Ficha del cliente
await p.goto(`${BASE}/app/clientes/${cli.id}`);
esperar(await visible(p.getByText("Audiencia inicial")), "la ficha del cliente muestra su agenda");

// Calendario (.ics)
const r = await p.request.get(`${BASE}/app/agenda/calendario`);
const ics = (await r.text()).replace(/\r\n /g, "");
esperar(r.headers()["content-type"]?.includes("text/calendar"), "descarga un archivo de calendario");
esperar(ics.includes("SUMMARY:Audiencia: Audiencia inicial — Ejecutivo Banco Andino"), "con el título y el proceso");
esperar(ics.includes(`DTSTART:${manana.replaceAll("-", "")}T143000Z`), "a la hora correcta");
esperar(ics.includes("LOCATION:Sala 3\\, Palacio de Justicia"), "y el lugar");

// Editar: pasa a vencimiento de todo el día
await p.goto(`${BASE}/app/agenda`);
await p.getByRole("link", { name: "Audiencia inicial", exact: true }).click();
await p.locator("#ev-titulo").waitFor();
await p.selectOption("#ev-tipo", "vencimiento");
await p.fill("#ev-titulo", "Vence traslado de excepciones");
await p.check("input[name=todo_el_dia]");
await p.getByRole("button", { name: "Guardar cambios" }).click();
await p.waitForURL(/\/app\/agenda$/);
esperar(await visible(p.getByText("Vence traslado de excepciones")), "guarda los cambios");
esperar(await visible(p.getByText("Todo el día")), "como compromiso de todo el día");

// Otro bufete no lo ve
const po = await entrar(otroEmail);
await po.goto(`${BASE}/app/agenda`);
esperar(!(await po.getByText("Vence traslado de excepciones").isVisible()), "otro bufete no ve la agenda");
await po.goto(`${BASE}/app/agenda/${ev.id}`);
esperar(await visible(po.getByRole("heading", { name: "Esta página no existe" })), "ni abre el compromiso");
const icsOtro = await (await po.request.get(`${BASE}/app/agenda/calendario?id=${ev.id}`)).text();
esperar(!icsOtro.includes("BEGIN:VEVENT"), "ni lo descarga en su calendario");

// Quitar de la agenda
p.on("dialog", (d) => d.accept());
await p.goto(`${BASE}/app/agenda/${ev.id}`);
await p.getByRole("button", { name: "Quitar de la agenda" }).click();
await p.waitForURL(/\/app\/agenda$/);
esperar((await rest(`eventos?id=eq.${ev.id}&select=id`)).length === 0, "se quita de la agenda");

// Sin desplazamiento hacia los lados en el celular
await p.goto(`${BASE}/app/agenda?nuevo=1`);
await p.locator("#ev-titulo").waitFor();
const ancho = await p.evaluate(() => document.documentElement.scrollWidth);
esperar(ancho <= 390, `el formulario cabe en el celular (${ancho}px)`);

await nav.close();
if (fallas) {
  console.log(`\n${fallas} prueba(s) fallaron`);
  process.exit(1);
}
console.log("\nTODAS LAS PRUEBAS DE LA AGENDA PASARON");
