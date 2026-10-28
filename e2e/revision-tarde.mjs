// Prueba de la segunda revisión del día (tarde) de punta a punta (sin navegador).
// Requiere Supabase local + CPNU/Resend falsos (npm run cpnu:falso) + app corriendo con:
//   CPNU_BASE_URL=http://127.0.0.1:4448 RESEND_API_URL=http://127.0.0.1:4449 ROBOT_PRESUPUESTO_MS=2500
//   ROBOT_ESPERA_MS=500 ROBOT_SEGUNDOS_REINTENTO=3 ROBOT_REINTENTAR_SIEMPRE=1 ROBOT_HORA_CORREOS=24:00 npm start
import fs from "node:fs";

const BASE = process.argv[2] ?? "http://localhost:3000";
const env = Object.fromEntries(
  fs.readFileSync(".env.local", "utf8").split("\n").filter((l) => l.includes("=")).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)])
);
const SB = env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = env.SUPABASE_SERVICE_ROLE_KEY;
const CPNU = process.env.CPNU_FALSO ?? "http://127.0.0.1:4448";
const RESEND = process.env.RESEND_FALSO ?? "http://127.0.0.1:4449";
const H = { apikey: KEY, Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" };
const AUTH = { authorization: `Bearer ${env.CRON_SECRET}` };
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
const correosDe = async (email) => ((await (await fetch(`${RESEND}/__correos`)).json()) ?? []).filter((c) => c.to.includes(email));
async function esperarNota(nota, maxSeg = 90) {
  for (let i = 0; i < maxSeg; i++) {
    if ((await rest(`robot_ejecuciones?nota=eq.${nota}&select=id`)).length > 0) return true;
    await dormir(1000);
  }
  return false;
}

// Empezar limpio (el robot toma TODOS los bufetes)
await rest("robot_ejecuciones?id=gt.0", { method: "DELETE" });
await rest("procesos?archivado=eq.false", { method: "PATCH", body: JSON.stringify({ archivado: true }) });

const t = Date.now().toString(36);
const email = `tarde.${t}@prueba.co`;
const u = await (
  await fetch(`${SB}/auth/v1/admin/users`, {
    method: "POST",
    headers: H,
    body: JSON.stringify({ email, password: "ClaveSegura123", email_confirm: true, user_metadata: { nombre: "Tarde", bufete: `Bufete Tarde ${t}` } }),
  })
).json();
const [perfil] = await rest(`usuarios?id=eq.${u.id}&select=organizacion_id`);
const org = perfil.organizacion_id;
const radicados = Array.from({ length: 14 }, (_, i) => `110013103002202600${String(i + 1).padStart(3, "0")}00`);
await rest("procesos", {
  method: "POST",
  body: JSON.stringify(radicados.map((radicado) => ({ organizacion_id: org, radicado, responsable_id: u.id }))),
});

// Sin secreto: rechazado
esperar((await fetch(`${BASE}/api/cron/robot-tarde`)).status === 401, "la revisión de la tarde sin CRON_SECRET responde 401");

// 1) Madrugada: carga el historial completo (sin avisos) y cierra el día
await fetch(`${BASE}/api/cron/robot`, { headers: AUTH });
esperar(await esperarNota("dia_cerrado"), "la revisión de la madrugada cierra el día");
const tras = await rest(`procesos?organizacion_id=eq.${org}&select=id,radicado,estado_consulta`);
esperar(tras.every((p) => p.estado_consulta === "ok"), "los 14 procesos quedan 'Al día' por la mañana");

// Lo consultado por la mañana quedó antes del corte de la tarde (el mediodía, o el arranque si se prueba antes).
// Un proceso se "consultó a mano" después del corte: la tarde no lo repite.
const madrugada = new Date(Date.now() - 13 * 3600_000).toISOString();
const despuesDelCorte = new Date(Date.now() + 10 * 60_000).toISOString();
await rest(`procesos?organizacion_id=eq.${org}`, { method: "PATCH", body: JSON.stringify({ ultima_consulta: madrugada }) });
const aMano = tras.find((p) => p.radicado === radicados[13]);
await rest(`procesos?id=eq.${aMano.id}`, { method: "PATCH", body: JSON.stringify({ ultima_consulta: despuesDelCorte }) });

// El juzgado publica una actuación al mediodía en el primer proceso
const hoy = new Date().toLocaleDateString("en-CA", { timeZone: "America/Bogota" });
await fetch(`${CPNU}/__agregar?radicado=${radicados[0]}&actuacion=Fijacion%20Estado&anotacion=Estado%20de%20la%20tarde%20${t}&fecha=${hoy}`, {
  method: "POST",
});
await fetch(`${RESEND}/__correos`, { method: "DELETE" });

// 2) Tarde (como Vercel Cron a las 3:00 p. m.)
const inicio = Date.now();
const res = await fetch(`${BASE}/api/cron/robot-tarde`, { headers: AUTH });
const cuerpo = await res.json();
esperar(res.status === 202 && cuerpo.turno === "tarde" && Date.now() - inicio < 3000, "la tarde responde de inmediato (202) y trabaja en segundo plano");
esperar(await esperarNota("tarde_cerrada"), `la revisión de la tarde termina y se cierra (${Math.round((Date.now() - inicio) / 1000)} s)`);

const ejec = await rest("robot_ejecuciones?select=eslabon,procesados,nota,turno&order=id");
const eslabonesTarde = ejec.filter((e) => e.turno === "tarde" && e.eslabon >= 0);
const consultasTarde = eslabonesTarde.reduce((s, e) => s + e.procesados, 0);
esperar(eslabonesTarde.length >= 2, `la tarde trabaja en ${eslabonesTarde.length} eslabones encadenados (el corte viaja por la cadena)`);
esperar(consultasTarde === 13, `la tarde vuelve a consultar los 13 revisados por la mañana, una sola vez cada uno (total ${consultasTarde})`);
const [manual] = await rest(`procesos?id=eq.${aMano.id}&select=ultima_consulta`);
esperar(new Date(manual.ultima_consulta).getTime() === new Date(despuesDelCorte).getTime(), "no repite el proceso que ya se consultó después del mediodía");
esperar(ejec.filter((e) => e.nota === "dia_cerrado").length === 1, "la tarde no vuelve a cerrar el día de la mañana");
esperar(
  ejec.some((e) => e.turno === "manana" && e.eslabon >= 0) && ejec.every((e) => e.turno === "manana" || e.turno === "tarde"),
  "los eslabones de la mañana quedan marcados como mañana (la bitácora distingue los turnos)"
);

const avisos = await rest(`notificaciones?organizacion_id=eq.${org}&select=enviada_email,actuacion:actuaciones(anotacion)`);
const delaTarde = avisos.filter((a) => a.actuacion?.anotacion?.includes(`Estado de la tarde ${t}`));
esperar(delaTarde.length === 1, "la actuación nueva de la tarde aparece en Avisos");
esperar(delaTarde.every((a) => a.enviada_email === false), "y queda pendiente para el correo (no se envió todavía)");
esperar((await correosDe(email)).length === 0, "la tarde NO envía correos (cuida el límite diario de Resend)");

// 3) Si Vercel la lanza otra vez el mismo día, no repite nada
const antes = (await rest("robot_ejecuciones?select=id")).length;
await fetch(`${BASE}/api/cron/robot-tarde`, { headers: AUTH });
await dormir(4000);
esperar((await rest("robot_ejecuciones?select=id")).length === antes, "una segunda llamada a la tarde el mismo día no consulta ni anota nada");

// 4) La mañana siguiente: el correo diario incluye lo que encontró la tarde
await rest("robot_ejecuciones?nota=eq.dia_cerrado", { method: "DELETE" });
await fetch(`${BASE}/api/cron/robot?eslabon=1&accion=cerrar`, { headers: AUTH });
let correo;
for (let i = 0; i < 30 && !correo; i++) {
  await dormir(1000);
  correo = (await correosDe(email)).find((c) => c.html.includes(`Estado de la tarde ${t}`));
}
esperar(!!correo, "el correo de la mañana siguiente trae la actuación que encontró la tarde");
const [despues] = await rest(`notificaciones?organizacion_id=eq.${org}&select=enviada_email&limit=1`);
esperar(despues?.enviada_email === true, "y queda marcada como enviada (no se repite)");

// Limpieza
await fetch(`${SB}/auth/v1/admin/users/${u.id}`, { method: "DELETE", headers: H });
await rest(`organizaciones?id=eq.${org}`, { method: "DELETE" });
await rest("robot_ejecuciones?id=gt.0", { method: "DELETE" });

if (fallas) {
  console.log(`\n${fallas} prueba(s) fallaron`);
  process.exit(1);
}
console.log("\nTODAS LAS PRUEBAS DE LA REVISIÓN DE LA TARDE PASARON");
