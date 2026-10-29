// Rama Judicial lenta: el robot nunca pasa del límite de tiempo de Vercel (60 s por función).
// Si un eslabón se pasara, Vercel lo mataría y la cadena se rompería: el robot se detendría ese día.
// Requiere Supabase local + CPNU falso (npm run cpnu:falso) + app corriendo con el .env.local de pruebas
// (ROBOT_PRESUPUESTO_MS=2500, ROBOT_ESPERA_MS=500, ROBOT_SEGUNDOS_REINTENTO=3, ROBOT_REINTENTAR_SIEMPRE=1, ROBOT_LIMITE_MS=12000).
import fs from "node:fs";

const BASE = process.argv[2] ?? "http://localhost:3000";
const CPNU = "http://127.0.0.1:4448";
const env = Object.fromEntries(
  fs.readFileSync(".env.local", "utf8").split("\n").filter((l) => l.includes("=")).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)])
);
const SB = env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = env.SUPABASE_SERVICE_ROLE_KEY;
const LIMITE = Number(env.ROBOT_LIMITE_MS) || 52_000;
const H = { apikey: KEY, Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" };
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
const lenta = (ms) => fetch(`${CPNU}/__lenta?ms=${ms}`, { method: "POST" });

async function bufeteCon(radicados) {
  await rest(`robot_ejecuciones?id=gt.0`, { method: "DELETE" });
  await rest("procesos?archivado=eq.false", { method: "PATCH", body: JSON.stringify({ archivado: true }) });
  const t = Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  const u = await (
    await fetch(`${SB}/auth/v1/admin/users`, {
      method: "POST",
      headers: H,
      body: JSON.stringify({ email: `lenta.${t}@prueba.co`, password: "ClaveSegura123", email_confirm: true, user_metadata: { nombre: "Lenta", bufete: `Bufete Lento ${t}` } }),
    })
  ).json();
  const [perfil] = await rest(`usuarios?id=eq.${u.id}&select=organizacion_id`);
  await rest("procesos", { method: "POST", body: JSON.stringify(radicados.map((radicado) => ({ organizacion_id: perfil.organizacion_id, radicado, responsable_id: u.id }))) });
  return perfil.organizacion_id;
}

async function correrRobotHastaCerrar(maxSegundos) {
  await fetch(`${BASE}/api/cron/robot`, { headers: { authorization: `Bearer ${env.CRON_SECRET}` } });
  const inicio = Date.now();
  for (let i = 0; i < maxSegundos; i++) {
    await dormir(1000);
    if ((await rest("robot_ejecuciones?nota=eq.dia_cerrado&select=id")).length > 0) return Math.round((Date.now() - inicio) / 1000);
  }
  return null;
}

async function eslabonesTerminaronATiempo() {
  const ejec = await rest("robot_ejecuciones?eslabon=gte.0&nota=neq.dia_cerrado&select=eslabon,inicio,fin,procesados,nota&order=id");
  const sinTerminar = ejec.filter((e) => !e.fin);
  // Cada eslabón empieza a medir al llegar la llamada: su trabajo debe terminar antes del límite (+ 2 s para guardar)
  const largos = ejec.filter((e) => e.fin && new Date(e.fin) - new Date(e.inicio) > LIMITE + 2_000);
  return { ejec, sinTerminar, largos };
}

try {
  console.log("Rama lenta (1,5 s por respuesta): el robot hace pocos procesos por eslabón, pero no se corta");
  const radicados = [1, 2, 3, 4].map((i) => `110013103002202600${String(i).padStart(3, "0")}00`);
  const org = await bufeteCon(radicados);
  await lenta(1500);
  const seg = await correrRobotHastaCerrar(120);
  esperar(seg !== null, `la cadena termina y cierra el día (${seg} s)`);
  const { ejec, sinTerminar, largos } = await eslabonesTerminaronATiempo();
  esperar(sinTerminar.length === 0, "ningún eslabón quedó sin terminar (ninguno lo habría cortado Vercel)");
  esperar(largos.length === 0, `ningún eslabón pasó del límite de ${LIMITE / 1000} s`);
  esperar(ejec.length >= 3, `el trabajo se repartió en ${ejec.length} eslabones encadenados`);
  const procs = await rest(`procesos?organizacion_id=eq.${org}&select=estado_consulta,robot_reservado_hasta`);
  esperar(procs.every((p) => p.estado_consulta === "ok"), "los 4 procesos quedan 'Al día'");
  esperar(procs.every((p) => p.robot_reservado_hasta === null), "ninguno queda reservado");
  const log = await rest(`consultas_log?organizacion_id=eq.${org}&select=resultado`);
  esperar(log.length === 4 && log.every((l) => l.resultado === "ok"), `cada proceso se consultó una sola vez (${log.length} consultas)`);

  console.log("Rama MUY lenta (5 s por respuesta): la consulta se corta a tiempo y queda 'No consultado'");
  const org2 = await bufeteCon(["11001310300220260000500"]);
  await lenta(5000);
  const seg2 = await correrRobotHastaCerrar(150);
  esperar(seg2 !== null, `la cadena igual termina y cierra el día (${seg2} s)`);
  const r2 = await eslabonesTerminaronATiempo();
  esperar(r2.sinTerminar.length === 0, "ningún eslabón quedó sin terminar");
  esperar(r2.largos.length === 0, `ningún eslabón pasó del límite de ${LIMITE / 1000} s`);
  const [p2] = await rest(`procesos?organizacion_id=eq.${org2}&select=estado_consulta,error_consulta,intentos_fallidos,robot_reservado_hasta`);
  esperar(p2.estado_consulta === "error", "el proceso queda 'No consultado' (no se muestra como al día)");
  esperar(/respondió muy lento/.test(p2.error_consulta ?? ""), `con un mensaje claro: "${p2.error_consulta}"`);
  esperar(p2.intentos_fallidos >= 2, `el robot lo reintentó (${p2.intentos_fallidos} intentos)`);
  esperar(p2.robot_reservado_hasta === null, "no queda reservado");
  const acts = await rest(`actuaciones?proceso_id=in.(${(await rest(`procesos?organizacion_id=eq.${org2}&select=id`)).map((p) => p.id).join(",")})&select=id`);
  esperar(acts.length === 0, "no se guardó información a medias");
} finally {
  await lenta(0);
}

console.log(fallas === 0 ? "\nTODO OK" : `\n${fallas} FALLAS`);
process.exit(fallas === 0 ? 0 : 1);
