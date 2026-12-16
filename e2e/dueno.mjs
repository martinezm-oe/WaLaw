// Prueba del panel del dueño: solo el dueño lo ve, y desde ahí activa, renueva, suspende y extiende pruebas.
// Requiere Supabase local + app corriendo con CORREOS_DUENOS=dueno.walaw@prueba.co (está en .env.local).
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
const visible = (loc, timeout = 10_000) => loc.waitFor({ timeout }).then(() => true, () => false);
const hoy = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Bogota" });
const masMeses = (f, n) => {
  const [a, m, d] = f.split("-").map(Number);
  const ultimo = new Date(Date.UTC(a, m - 1 + n + 1, 0)).getUTCDate();
  return new Date(Date.UTC(a, m - 1 + n, Math.min(d, ultimo))).toISOString().slice(0, 10);
};

const t = Date.now().toString(36);
async function crearUsuario(email, bufete) {
  const lista = await (await fetch(`${SB}/auth/v1/admin/users?per_page=1000`, { headers: H })).json();
  const viejo = lista.users.find((u) => u.email === email);
  if (viejo) {
    const [pf] = await rest(`usuarios?id=eq.${viejo.id}&select=organizacion_id`);
    await fetch(`${SB}/auth/v1/admin/users/${viejo.id}`, { method: "DELETE", headers: H });
    if (pf) await rest(`organizaciones?id=eq.${pf.organizacion_id}`, { method: "DELETE" });
  }
  const u = await (
    await fetch(`${SB}/auth/v1/admin/users`, {
      method: "POST",
      headers: H,
      body: JSON.stringify({ email, password: "ClaveSegura123", email_confirm: true, user_metadata: { nombre: bufete, bufete } }),
    })
  ).json();
  const [pf] = await rest(`usuarios?id=eq.${u.id}&select=organizacion_id`);
  return { id: u.id, email, org: pf.organizacion_id };
}
const dueno = await crearUsuario("dueno.walaw@prueba.co", "Walaw Dueño");
const cliente = await crearUsuario(`cliente.${t}@prueba.co`, `Bufete Cliente ${t}`);
await rest("solicitudes_demo", { method: "POST", body: JSON.stringify({ nombre: "Laura Demo", email: `laura.${t}@firma.co`, bufete: `Firma ${t}`, procesos_aprox: 120 }) });
const bufete = async () => (await rest(`organizaciones?id=eq.${cliente.org}&select=plan,estado_suscripcion,suscripcion_hasta,fecha_fin_prueba`))[0];

const nav = await chromium.launch();
async function entrar(email) {
  const p = await (await nav.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
  p.on("dialog", (d) => d.accept());
  await p.goto(`${BASE}/ingresar`);
  await p.fill("#email", email);
  await p.fill("#password", "ClaveSegura123");
  await p.click("button[type=submit]");
  await p.waitForURL(/\/app$/);
  // La primera vez aparece el recorrido de bienvenida (e2e/bienvenida.mjs lo prueba): se cierra para seguir
  if (await p.getByRole("dialog", { name: "Te damos la bienvenida a Walaw" }).waitFor({ timeout: 3000 }).then(() => true, () => false)) {
    await p.keyboard.press("Escape");
  }
  return p;
}

// Un cliente no ve el panel
const pc = await entrar(cliente.email);
esperar(!(await pc.getByRole("link", { name: "Panel del dueño" }).isVisible()), "un cliente no ve el enlace al panel");
const r404 = await pc.goto(`${BASE}/app/dueno`);
esperar(r404.status() === 404, "si un cliente abre /app/dueno, la página no existe (404)");

// Un día de robot de ejemplo (ayer): 120 consultas, 2 con error, 5 nuevas y 3 correos
const ayer = new Date(Date.now() - 86_400_000).toLocaleDateString("en-CA", { timeZone: "America/Bogota" });
const filasRobot = await rest("robot_ejecuciones", {
  method: "POST",
  body: JSON.stringify([
    { dia: ayer, eslabon: 0, turno: "manana", procesados: 120, nuevas: 5, errores: 2, fin: new Date().toISOString(), nota: "terminado" },
    { dia: ayer, eslabon: -1, turno: "manana", procesados: 3, nuevas: 5, errores: 0, fin: new Date().toISOString(), nota: "dia_cerrado" },
    // Revisión de la tarde del mismo día: 118 consultas, 1 nueva
    { dia: ayer, eslabon: 0, turno: "tarde", procesados: 118, nuevas: 1, errores: 0, fin: new Date().toISOString(), nota: "terminado" },
    { dia: ayer, eslabon: -1, turno: "tarde", procesados: 0, nuevas: 0, errores: 0, fin: new Date().toISOString(), nota: "tarde_cerrada" },
  ]),
});

// El dueño sí
const pd = await entrar(dueno.email);
await pd.getByRole("link", { name: "Panel del dueño" }).click();
await pd.waitForURL(/\/app\/dueno$/);
const tarjeta = pd.getByRole("group", { name: `Bufete Cliente ${t}`, exact: true });
esperar(await visible(tarjeta), "el dueño ve el bufete nuevo en el panel");
esperar(await visible(tarjeta.getByText(/Prueba · 1[45] días/)), "muestra que está en prueba y cuántos días le quedan");
esperar(await visible(pd.getByText(`Firma ${t}`, { exact: false })), "ve las solicitudes de demo");
esperar(await visible(pd.getByText("Robot: revisión de la madrugada y de la tarde (últimos 7 días)")), "ve el estado del robot de la última semana");
esperar(await visible(pd.getByText(/120 consultas · 2 con error · 5 nuevas · 3 correos/)), "con lo que hizo cada madrugada");
esperar(await visible(pd.getByText(/118 consultas · 1 nuevas/)), "y lo que hizo cada tarde, aparte (sin correos)");
await rest(`robot_ejecuciones?id=in.(${filasRobot.map((f) => f.id).join(",")})`, { method: "DELETE" });

// Activar Profesional por 3 meses
await tarjeta.getByLabel("Pagó").selectOption("profesional");
await tarjeta.getByLabel("Meses", { exact: true }).selectOption("3");
await tarjeta.getByRole("button", { name: "Activar" }).click();
await visible(tarjeta.getByRole("button", { name: "Renovar" }));
let b = await bufete();
esperar(b.estado_suscripcion === "activa" && b.plan === "profesional" && b.suscripcion_hasta === masMeses(hoy(), 3), `activar 3 meses: activo hasta ${b.suscripcion_hasta}`);

// Renovar 1 mes: suma desde la fecha de vencimiento, no desde hoy
await tarjeta.getByLabel("Meses", { exact: true }).selectOption("1");
await tarjeta.getByRole("button", { name: "Renovar" }).click();
await pd.waitForTimeout(1500);
b = await bufete();
esperar(b.suscripcion_hasta === masMeses(masMeses(hoy(), 3), 1), `renovar suma desde el vencimiento (${b.suscripcion_hasta})`);

// Le quedan 3 días: el bufete ve el aviso
await rest(`organizaciones?id=eq.${cliente.org}`, {
  method: "PATCH",
  body: JSON.stringify({ suscripcion_hasta: new Date(Date.now() + 2 * 86_400_000).toLocaleDateString("en-CA", { timeZone: "America/Bogota" }) }),
});
await pc.goto(`${BASE}/app`);
esperar(await visible(pc.getByText("Tu suscripción vence el")), "el bufete ve el aviso cuando faltan pocos días");
await pc.goto(`${BASE}/app/ajustes`);
esperar(await visible(pc.getByText(/activo hasta el/)), "en Ajustes ve hasta cuándo está activo");

// Suspender
await pd.reload();
await tarjeta.getByRole("button", { name: "Suspender" }).click();
await pd.waitForTimeout(1500);
b = await bufete();
esperar(b.estado_suscripcion === "vencida", "suspender deja de vigilar el bufete");
await pc.goto(`${BASE}/app`);
esperar(await visible(pc.getByText("Walaw dejó de vigilar")), "el bufete suspendido ve el aviso rojo");

// Más días de prueba
await pd.reload();
await tarjeta.getByRole("button", { name: "+15 días de prueba" }).click();
await pd.waitForTimeout(1500);
b = await bufete();
const dias = Math.round((Date.parse(b.fecha_fin_prueba) - Date.now()) / 86_400_000);
esperar(b.estado_suscripcion === "prueba" && dias === 15, `+15 días de prueba (quedan ${dias})`);

// Activo sin vencimiento (p. ej. el bufete del propio dueño)
await pd.reload();
await tarjeta.getByRole("button", { name: "Activo sin vencimiento" }).click();
await pd.waitForTimeout(1500);
b = await bufete();
esperar(b.estado_suscripcion === "activa" && b.suscripcion_hasta === null, "activo sin fecha de vencimiento");

// Registrar un pago: renueva y aparece en el historial y en el ingreso mensual
await pd.reload();
const detalle = tarjeta.getByText("Registrar pago");
await detalle.click();
await tarjeta.getByLabel("Plan").selectOption("firma");
await tarjeta.locator("input[name=monto]").fill("749000");
await tarjeta.getByLabel("Meses pagados").selectOption("6");
await tarjeta.locator("select[name=medio]").selectOption("nequi");
await tarjeta.locator("input[name=referencia]").fill("NEQUI-12345");
await tarjeta.getByRole("button", { name: "Registrar y renovar" }).click();
await pd.waitForTimeout(1500);
b = await bufete();
esperar(b.estado_suscripcion === "activa" && b.plan === "firma" && b.suscripcion_hasta === masMeses(hoy(), 6), `el pago renueva el plan (hasta ${b.suscripcion_hasta})`);
const pagos = await rest(`pagos?organizacion_id=eq.${cliente.org}&select=monto,meses,medio,referencia`);
esperar(pagos.length === 1 && Number(pagos[0].monto) === 749000 && pagos[0].medio === "nequi" && pagos[0].referencia === "NEQUI-12345", "el pago queda guardado");
await pd.reload();
esperar(await visible(pd.getByText("NEQUI-12345")), "el pago aparece en el historial del panel");
esperar(await visible(pd.getByText("Ingreso mensual (bufetes al día)")), "el panel muestra el ingreso mensual (MRR)");

// Un cliente no puede descargar el respaldo del dueño
const resp = await pc.request.get(`${BASE}/app/dueno/respaldo?tabla=pagos`);
esperar(resp.status() === 404, "un cliente no puede descargar el respaldo del dueño");
// El dueño sí, y trae el pago
const csv = await (await pd.request.get(`${BASE}/app/dueno/respaldo?tabla=pagos`)).text();
esperar(csv.includes("NEQUI-12345") && csv.toLowerCase().includes("bufete"), "el dueño descarga el respaldo de pagos en CSV");

await nav.close();
for (const u of [dueno, cliente]) {
  await fetch(`${SB}/auth/v1/admin/users/${u.id}`, { method: "DELETE", headers: H });
  await rest(`organizaciones?id=eq.${u.org}`, { method: "DELETE" });
}
await rest(`solicitudes_demo?email=eq.laura.${t}@firma.co`, { method: "DELETE" });

if (fallas) {
  console.log(`\n${fallas} prueba(s) fallaron`);
  process.exit(1);
}
console.log("\nTODAS LAS PRUEBAS DEL PANEL DEL DUEÑO PASARON");
