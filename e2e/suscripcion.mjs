// Prueba: prueba gratis vencida → la app lo dice claro y no consulta la Rama;
// y "Consultar ahora" no repite consultas por clics seguidos.
// Requiere Supabase local + CPNU falso + app corriendo (ver scripts/probar-todo.sh).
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

const t = Date.now().toString(36);
const email = `vencida.${t}@prueba.co`;
const u = await (
  await fetch(`${SB}/auth/v1/admin/users`, {
    method: "POST",
    headers: H,
    body: JSON.stringify({ email, password: "ClaveSegura123", email_confirm: true, user_metadata: { nombre: "Vencida", bufete: `Bufete Vencido ${t}` } }),
  })
).json();
const [pf] = await rest(`usuarios?id=eq.${u.id}&select=organizacion_id`);
const org = pf.organizacion_id;
const [proceso] = await rest("procesos", {
  method: "POST",
  body: JSON.stringify({ organizacion_id: org, radicado: "11001310300220260001500", responsable_id: u.id }),
});
const consultas = async () => (await rest(`consultas_log?proceso_id=eq.${proceso.id}&select=id`)).length;

const nav = await chromium.launch();
const p = await (await nav.newContext({ viewport: { width: 390, height: 844 } })).newPage();
await p.goto(`${BASE}/ingresar`);
await p.fill("#email", email);
await p.fill("#password", "ClaveSegura123");
await p.click("button[type=submit]");
await p.waitForURL(/\/app$/);

// Prueba vigente: se puede consultar, pero dos clics seguidos = una sola consulta
await p.goto(`${BASE}/app/procesos/${proceso.id}`);
const boton = p.getByRole("button", { name: "Consultar ahora" });
esperar(await boton.isVisible(), "con la prueba vigente aparece 'Consultar ahora'");
await boton.click();
for (let i = 0; i < 30 && (await consultas()) === 0; i++) await p.waitForTimeout(500);
await p.getByRole("button", { name: "Consultar ahora" }).waitFor();
// Segundo clic ya con la primera consulta terminada: debe ignorarse (pausa de 1 minuto)
const respuesta = p.waitForResponse((r) => r.request().method() === "POST");
await p.getByRole("button", { name: "Consultar ahora" }).click();
await respuesta;
await p.waitForTimeout(1000);
esperar((await consultas()) === 1, `dos clics seguidos hacen una sola consulta a la Rama (hubo ${await consultas()})`);

// Se vence la prueba
await rest(`organizaciones?id=eq.${org}`, {
  method: "PATCH",
  body: JSON.stringify({ fecha_fin_prueba: new Date(Date.now() - 86_400_000).toISOString() }),
});
await p.goto(`${BASE}/app`);
const aviso = p.getByRole("alert").filter({ hasText: "Walaw dejó de vigilar" });
esperar(await aviso.isVisible(), "el aviso dice claramente que Walaw dejó de vigilar los procesos");
await p.goto(`${BASE}/app/procesos/${proceso.id}`);
esperar((await p.getByRole("button", { name: "Consultar ahora" }).count()) === 0, "con la prueba vencida no aparece 'Consultar ahora'");
esperar(await p.locator("h1").isVisible(), "los datos guardados se siguen viendo");

await p.goto(`${BASE}/app/procesos/nuevo`);
await p.fill("#radicado", "11001310300220260001600");
await p.getByRole("button", { name: /Registrar/ }).first().click();
const visible = (loc) => loc.waitFor({ timeout: 15_000 }).then(() => true, () => false);
esperar(await visible(p.getByText("Tu periodo de prueba terminó: Walaw no está vigilando")), "no deja registrar procesos nuevos y explica por qué");

const api = await p.request.post(`${BASE}/api/procesos/consultar-pendientes`);
esperar(api.status() === 403, "la consulta de pendientes responde 403 con la prueba vencida");
esperar((await consultas()) === 1, "con la prueba vencida no se hizo ninguna consulta nueva a la Rama");

await nav.close();
await fetch(`${SB}/auth/v1/admin/users/${u.id}`, { method: "DELETE", headers: H });
await rest(`organizaciones?id=eq.${org}`, { method: "DELETE" });

if (fallas) {
  console.log(`\n${fallas} prueba(s) fallaron`);
  process.exit(1);
}
console.log("\nTODAS LAS PRUEBAS DE SUSCRIPCIÓN PASARON");
