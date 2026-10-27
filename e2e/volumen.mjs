// Prueba de volumen: un bufete grande (más de 1000 procesos y actuaciones).
// Supabase entrega máximo 1000 filas por consulta; los reportes deben traer TODO.
// Requiere Supabase local + app corriendo (ver scripts/probar-todo.sh).
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const ExcelJS = require("exceljs");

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
let fallas = 0;
const esperar = (cond, msg) => {
  console.log(cond ? "  ok " : "  FALLÓ", msg);
  if (!cond) fallas++;
};

const PROCESOS = 1100;
const ACTUACIONES = 1500;
const t = Date.now().toString(36);
const email = `grande.${t}@prueba.co`;
const u = await (
  await fetch(`${SB}/auth/v1/admin/users`, {
    method: "POST",
    headers: H,
    body: JSON.stringify({ email, password: "ClaveSegura123", email_confirm: true, user_metadata: { nombre: "Gran Bufete", bufete: `Bufete Grande ${t}` } }),
  })
).json();
const [pf] = await rest(`usuarios?id=eq.${u.id}&select=organizacion_id`);
const org = pf.organizacion_id;

// Procesos ya consultados (para que nadie intente consultarlos en la Rama)
const procesos = await rest("procesos?select=id", {
  method: "POST",
  body: JSON.stringify(
    Array.from({ length: PROCESOS }, (_, i) => ({
      organizacion_id: org,
      radicado: `0500131030082019${String(i).padStart(5, "0")}00`,
      estado_consulta: "ok",
      ultima_consulta: new Date().toISOString(),
      fecha_ultima_actuacion: "2025-03-31",
    }))
  ),
});
await rest("actuaciones", {
  method: "POST",
  headers: { Prefer: "return=minimal" },
  body: JSON.stringify(
    Array.from({ length: ACTUACIONES }, (_, i) => ({
      organizacion_id: org,
      proceso_id: procesos[i % PROCESOS].id,
      fecha: `2025-03-${String((i % 28) + 1).padStart(2, "0")}`,
      actuacion: `Actuación ${i}`,
      hash: `volumen-${t}-${i}`,
    }))
  ),
});

const nav = await chromium.launch();
const ctx = await nav.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true });
const p = await ctx.newPage();
await p.goto(`${BASE}/ingresar`);
await p.fill("#email", email);
await p.fill("#password", "ClaveSegura123");
await p.click("button[type=submit]");
await p.waitForURL(/\/app$/);

async function bajar(url, hoja) {
  const r = await p.request.get(`${BASE}${url}`, { timeout: 60_000 });
  const ruta = path.join(CAPTURAS, `volumen-${t}.xlsx`);
  fs.writeFileSync(ruta, await r.body());
  const libro = new ExcelJS.Workbook();
  await libro.xlsx.readFile(ruta);
  return libro.getWorksheet(hoja).rowCount - 1; // sin el encabezado
}

const nProcesos = await bajar("/app/reportes/procesos", "Procesos");
esperar(nProcesos === PROCESOS, `el Excel de procesos trae los ${PROCESOS} (trajo ${nProcesos})`);
const nAct = await bajar("/app/reportes/actuaciones?desde=2025-03-01&hasta=2025-03-31", "Actuaciones");
esperar(nAct === ACTUACIONES, `el Excel de actuaciones trae las ${ACTUACIONES} (trajo ${nAct})`);
const nReg = await bajar("/app/reportes/registro", "Detalle");
esperar(nReg >= PROCESOS, `el informe de registro incluye los ${PROCESOS} procesos (trajo ${nReg} filas)`);

await p.goto(`${BASE}/app`);
esperar(await p.getByText(PROCESOS.toLocaleString("es-CO")).first().isVisible().catch(() => false) || (await p.getByText(String(PROCESOS)).first().isVisible().catch(() => false)), `el tablero cuenta los ${PROCESOS} procesos vigilados`);

await nav.close();
await fetch(`${SB}/auth/v1/admin/users/${u.id}`, { method: "DELETE", headers: H });
await rest(`organizaciones?id=eq.${org}`, { method: "DELETE" });

if (fallas) {
  console.log(`\n${fallas} prueba(s) fallaron`);
  process.exit(1);
}
console.log("\nTODAS LAS PRUEBAS DE VOLUMEN PASARON");
