// Prueba: si se hace tarde (7:40 a. m.), los correos salen aunque el robot no haya terminado, y el robot sigue.
// Requiere la app corriendo con ROBOT_HORA_CORREOS=00:00 (la "hora de los correos" ya pasó):
//   ROBOT_HORA_CORREOS=00:00 npx next start
// No está en probar-todo.sh porque necesita esa variable distinta.
import fs from "node:fs";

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
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
let fallas = 0;
const esperar = (cond, msg) => {
  console.log(cond ? "  ok " : "  FALLÓ", msg);
  if (!cond) fallas++;
};

await rest("robot_ejecuciones?id=gt.0", { method: "DELETE" });
await rest("procesos?archivado=eq.false", { method: "PATCH", body: JSON.stringify({ archivado: true }) });
const t = Date.now().toString(36);
const u = await (
  await fetch(`${SB}/auth/v1/admin/users`, {
    method: "POST",
    headers: H,
    body: JSON.stringify({ email: `tarde.${t}@prueba.co`, password: "ClaveSegura123", email_confirm: true, user_metadata: { nombre: "Tarde", bufete: `Bufete Tarde ${t}` } }),
  })
).json();
const [pf] = await rest(`usuarios?id=eq.${u.id}&select=organizacion_id`);
await rest("procesos", {
  method: "POST",
  body: JSON.stringify(
    Array.from({ length: 40 }, (_, i) => ({ organizacion_id: pf.organizacion_id, radicado: `110013103002202600${String(i + 1).padStart(3, "0")}00` }))
  ),
});

await fetch(`${BASE}/api/cron/robot`, { headers: { authorization: `Bearer ${env.CRON_SECRET}` } });
let terminado = false;
for (let i = 0; i < 120 && !terminado; i++) {
  await dormir(1000);
  const est = await rest(`procesos?organizacion_id=eq.${pf.organizacion_id}&select=estado_consulta`);
  terminado = est.every((p) => p.estado_consulta !== "pendiente");
}
await dormir(3000);
const ejec = await rest("robot_ejecuciones?select=id,eslabon,inicio,nota&order=id");
const cierre = ejec.find((e) => e.nota === "dia_cerrado");
const eslabones = ejec.filter((e) => e.eslabon >= 0);
const despuesDelCierre = eslabones.filter((e) => cierre && e.id > cierre.id).length;
console.log(`  (${eslabones.length} eslabones; ${despuesDelCierre} siguieron trabajando después del cierre)`);
esperar(terminado, "el robot igual consulta los 40 procesos");
esperar(!!cierre, "el día se cerró (salieron los correos)");
esperar(despuesDelCierre > 0, "los correos salieron ANTES de que el robot terminara");
esperar(ejec.filter((e) => e.nota === "dia_cerrado").length === 1, "un solo cierre en el día (no se envían dos correos)");

await fetch(`${SB}/auth/v1/admin/users/${u.id}`, { method: "DELETE", headers: H });
await rest(`organizaciones?id=eq.${pf.organizacion_id}`, { method: "DELETE" });
if (fallas) {
  console.log(`\n${fallas} prueba(s) fallaron`);
  process.exit(1);
}
console.log("\nTODAS LAS PRUEBAS DEL CIERRE ANTICIPADO PASARON");
