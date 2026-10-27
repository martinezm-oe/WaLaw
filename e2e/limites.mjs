// Prueba de límites del plan: un bufete en plan Básico (100 procesos, 3 personas) llega al tope.
// Requiere Supabase local + CPNU falso + app corriendo (ver scripts/probar-todo.sh).
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const ExcelJS = require("exceljs");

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

const t = Date.now().toString(36);
const email = `limite.${t}@prueba.co`;
const u = await (
  await fetch(`${SB}/auth/v1/admin/users`, {
    method: "POST",
    headers: H,
    body: JSON.stringify({ email, password: "ClaveSegura123", email_confirm: true, user_metadata: { nombre: "Lina Límite", bufete: `Bufete Básico ${t}` } }),
  })
).json();
const [pf] = await rest(`usuarios?id=eq.${u.id}&select=organizacion_id`);
const org = pf.organizacion_id;
await rest(`organizaciones?id=eq.${org}`, { method: "PATCH", body: JSON.stringify({ plan: "basico", estado_suscripcion: "activa", suscripcion_hasta: null }) });

// 99 procesos activos + 1 archivado (el archivado no cuenta)
const radicado = (i) => `0800131030022020${String(i).padStart(5, "0")}00`;
await rest("procesos", {
  method: "POST",
  headers: { Prefer: "return=minimal" },
  body: JSON.stringify(
    Array.from({ length: 100 }, (_, i) => ({
      organizacion_id: org,
      radicado: radicado(i),
      estado_consulta: "ok",
      ultima_consulta: new Date().toISOString(),
      archivado: i === 99,
    }))
  ),
});
const [archivado] = await rest(`procesos?organizacion_id=eq.${org}&archivado=eq.true&select=id`);
const activos = async () => (await rest(`procesos?organizacion_id=eq.${org}&archivado=eq.false&select=id`)).length;

const nav = await chromium.launch();
const p = await (await nav.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
await p.goto(`${BASE}/ingresar`);
await p.fill("#email", email);
await p.fill("#password", "ClaveSegura123");
await p.click("button[type=submit]");
await p.waitForURL(/\/app$/);

await p.goto(`${BASE}/app/procesos`);
esperar(await visible(p.getByText("99 de 100 en tu plan")), "la lista muestra el uso del plan (99 de 100)");

// El proceso 100 cabe
await p.goto(`${BASE}/app/procesos/nuevo`);
await p.fill("#radicado", "11001310300120200012300");
await p.getByRole("button", { name: "Registrar proceso" }).click();
await p.waitForURL(/\/app\/procesos\/[0-9a-f-]+/, { timeout: 60_000 });
esperar((await activos()) === 100, "el proceso número 100 se registra");

// El 101 no
await p.goto(`${BASE}/app/procesos/nuevo`);
await p.fill("#radicado", "05001310300820190045000");
await p.getByRole("button", { name: "Registrar proceso" }).click();
esperar(await visible(p.getByText("Tu plan Básico permite hasta 100 procesos activos.")), "el 101 no se registra y explica el límite");
esperar(await visible(p.getByText("los archivados no cuentan")), "sugiere archivar procesos terminados");
esperar((await activos()) === 100, "siguen 100 procesos activos");

// Reactivar un archivado con el plan lleno: no se puede
await p.goto(`${BASE}/app/procesos/${archivado.id}`);
await p.getByRole("button", { name: "Reactivar" }).click();
esperar(await visible(p.getByText("No se pudo reactivar:")), "reactivar con el plan lleno avisa en vez de pasarse del límite");

// Archivar 2 y subir un Excel con 3: entran 2, el tercero queda como "No cabe en tu plan"
const dos = await rest(`procesos?organizacion_id=eq.${org}&archivado=eq.false&select=id&limit=2`);
await rest(`procesos?id=in.(${dos.map((x) => x.id).join(",")})`, { method: "PATCH", body: JSON.stringify({ archivado: true }) });
const libro = new ExcelJS.Workbook();
const hoja = libro.addWorksheet("Procesos");
hoja.addRow(["Radicado", "Fuente", "Alias", "Correo del responsable"]);
for (const r of ["76001310300220210012300", "76001310300220210012400", "76001310300220210012500"]) hoja.addRow([r, "CPNU", "", ""]);
const ruta = path.join(os.tmpdir(), `limite-${t}.xlsx`);
await libro.xlsx.writeFile(ruta);
await p.goto(`${BASE}/app/procesos/nuevo`);
await p.setInputFiles("#archivo", ruta);
await p.getByRole("button", { name: "Cargar procesos" }).click();
esperar(await visible(p.getByText("Se registraron")), "el Excel registra los que caben");
esperar(await visible(p.getByText("No cabe en tu plan.")), "y marca el que no cabe");
esperar((await activos()) === 100, "nunca se pasa de 100 procesos activos");

// Personas: Básico permite 3 (Lina + 2 invitaciones)
await p.goto(`${BASE}/app/equipo`);
for (const n of [1, 2, 3]) {
  await p.fill("#email", `invitado${n}.${t}@prueba.co`);
  await p.click("button:has-text('Invitar')");
  await p.waitForTimeout(1200);
}
esperar(await visible(p.getByText("Tu plan Básico permite hasta 3 personas.")), "la tercera invitación no cabe en el plan Básico");
esperar((await rest(`invitaciones?organizacion_id=eq.${org}&select=id`)).length === 2, "quedan solo 2 invitaciones");

await nav.close();
await fetch(`${SB}/auth/v1/admin/users/${u.id}`, { method: "DELETE", headers: H });
await rest(`organizaciones?id=eq.${org}`, { method: "DELETE" });

if (fallas) {
  console.log(`\n${fallas} prueba(s) fallaron`);
  process.exit(1);
}
console.log("\nTODAS LAS PRUEBAS DE LÍMITES DEL PLAN PASARON");
