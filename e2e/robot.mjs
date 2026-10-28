// Prueba del robot diario de punta a punta (sin navegador).
// Requiere Supabase local + CPNU falso + app corriendo con:
//   CPNU_BASE_URL=http://127.0.0.1:4448 ROBOT_PRESUPUESTO_MS=2500 ROBOT_ESPERA_MS=500 npm start
import fs from "node:fs";

const BASE = process.argv[2] ?? "http://localhost:3000";
const env = Object.fromEntries(
  fs.readFileSync(".env.local", "utf8").split("\n").filter((l) => l.includes("=")).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)])
);
const SB = env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = env.SUPABASE_SERVICE_ROLE_KEY;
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

// Empezar limpio: borrar el cierre de hoy y archivar procesos de otras pruebas (el robot toma TODOS los bufetes)
await rest(`robot_ejecuciones?id=gt.0`, { method: "DELETE" });
await rest("procesos?archivado=eq.false", { method: "PATCH", body: JSON.stringify({ archivado: true }) });

// Un bufete con 20 procesos pendientes y 1 archivado
const t = Date.now().toString(36);
const u = await (
  await fetch(`${SB}/auth/v1/admin/users`, {
    method: "POST",
    headers: H,
    body: JSON.stringify({ email: `robot.${t}@prueba.co`, password: "ClaveSegura123", email_confirm: true, user_metadata: { nombre: "Robot", bufete: `Bufete Robot ${t}` } }),
  })
).json();
const [perfil] = await rest(`usuarios?id=eq.${u.id}&select=organizacion_id`);
const org = perfil.organizacion_id;
const procesos = Array.from({ length: 20 }, (_, i) => ({
  organizacion_id: org,
  radicado: `110013103002202600${String(i + 1).padStart(3, "0")}00`,
  responsable_id: u.id,
  archivado: false,
}));
procesos.push({ organizacion_id: org, radicado: "05001310300820190045000", responsable_id: u.id, archivado: true });
await rest("procesos", { method: "POST", body: JSON.stringify(procesos) });

// Sin secreto: rechazado
esperar((await fetch(`${BASE}/api/cron/robot`)).status === 401, "sin CRON_SECRET responde 401");
esperar((await fetch(`${BASE}/api/cron/robot`, { headers: { authorization: "Bearer otro" } })).status === 401, "con secreto equivocado responde 401");

// Arranca el robot (como Vercel Cron)
const inicio = Date.now();
const res1 = await fetch(`${BASE}/api/cron/robot`, { headers: { authorization: `Bearer ${env.CRON_SECRET}` } });
esperar(res1.status === 202 && Date.now() - inicio < 3000, "el robot responde de inmediato (202) y trabaja en segundo plano");

// Esperar a que la cadena cierre el día
let cerrado = false;
for (let i = 0; i < 90 && !cerrado; i++) {
  await dormir(1000);
  cerrado = (await rest("robot_ejecuciones?nota=eq.dia_cerrado&select=id")).length > 0;
}
esperar(cerrado, `la cadena termina y cierra el día (${Math.round((Date.now() - inicio) / 1000)} s)`);

const estado = await rest(`procesos?organizacion_id=eq.${org}&select=radicado,estado_consulta,ultima_consulta,archivado,robot_reservado_hasta`);
const activos = estado.filter((p) => !p.archivado);
esperar(activos.every((p) => p.estado_consulta === "ok"), "los 20 procesos quedan 'Al día'");
esperar(activos.every((p) => p.robot_reservado_hasta === null), "ninguno queda reservado");
esperar(estado.find((p) => p.archivado).ultima_consulta === null, "el archivado no se consulta");

const ejec = await rest("robot_ejecuciones?select=eslabon,procesados,nota&order=id");
const eslabones = ejec.filter((e) => e.eslabon >= 0);
const total = eslabones.reduce((s, e) => s + e.procesados, 0);
esperar(eslabones.length >= 2, `trabajó en ${eslabones.length} eslabones encadenados`);
esperar(total === 20, `cada proceso se consultó exactamente una vez (total ${total})`);
const log = await rest(`consultas_log?organizacion_id=eq.${org}&select=id`);
esperar(log.length === 20, "20 consultas en la bitácora");
const avisosIniciales = await rest(`notificaciones?organizacion_id=eq.${org}&select=id`);
esperar(avisosIniciales.length === 0, "la primera consulta del robot NO genera avisos (todo el historial no es 'nuevo')");

// Segunda llamada el mismo día: no repite nada y no cierra dos veces
const antes = (await rest("robot_ejecuciones?select=id")).length;
await fetch(`${BASE}/api/cron/robot`, { headers: { authorization: `Bearer ${env.CRON_SECRET}` } });
await dormir(4000);
const despues = await rest("robot_ejecuciones?select=id,procesados,nota&order=id");
const cierres = despues.filter((e) => e.nota === "dia_cerrado").length;
esperar(despues.length === antes + 1 && despues.at(-1).procesados === 0 && cierres === 1, "otra ejecución el mismo día no repite consultas ni cierra dos veces");

// Limpieza
await fetch(`${SB}/auth/v1/admin/users/${u.id}`, { method: "DELETE", headers: H });
await rest(`organizaciones?id=eq.${org}`, { method: "DELETE" });

// ---------------------------------------------------------------------
// Escenario 2: la Rama se cae en medio de la ronda y luego se recupera
// (requiere ROBOT_SEGUNDOS_REINTENTO=3 y ROBOT_REINTENTAR_SIEMPRE=1 en la app)
// ---------------------------------------------------------------------
const CPNU = process.env.CPNU_FALSO ?? "http://127.0.0.1:4448";
async function bufeteConProcesos(n, etiqueta) {
  const usuario = await (
    await fetch(`${SB}/auth/v1/admin/users`, {
      method: "POST",
      headers: H,
      body: JSON.stringify({ email: `${etiqueta}.${t}@prueba.co`, password: "ClaveSegura123", email_confirm: true, user_metadata: { nombre: etiqueta, bufete: `Bufete ${etiqueta} ${t}` } }),
    })
  ).json();
  const [pf] = await rest(`usuarios?id=eq.${usuario.id}&select=organizacion_id`);
  await rest("procesos", {
    method: "POST",
    body: JSON.stringify(
      Array.from({ length: n }, (_, i) => ({ organizacion_id: pf.organizacion_id, radicado: `110013103002202600${String(i + 1).padStart(3, "0")}00` }))
    ),
  });
  return { usuario, org: pf.organizacion_id };
}
async function correrHastaCerrar(maxSeg = 120) {
  await rest(`robot_ejecuciones?id=gt.0`, { method: "DELETE" });
  await fetch(`${BASE}/api/cron/robot`, { headers: { authorization: `Bearer ${env.CRON_SECRET}` } });
  for (let i = 0; i < maxSeg; i++) {
    await dormir(1000);
    if ((await rest("robot_ejecuciones?nota=eq.dia_cerrado&select=id")).length > 0) return true;
  }
  return false;
}

await rest("procesos?archivado=eq.false", { method: "PATCH", body: JSON.stringify({ archivado: true }) });
const caida = await bufeteConProcesos(6, "caida");
// Las primeras 9 llamadas fallan (502): cada proceso gasta 3 (con sus reintentos internos) → 3 procesos fallan
await fetch(`${CPNU}/__caida?status=502&veces=9`, { method: "POST" });
const cerro2 = await correrHastaCerrar();
const est2 = await rest(`procesos?organizacion_id=eq.${caida.org}&select=estado_consulta,intentos_fallidos`);
const log2 = await rest(`consultas_log?organizacion_id=eq.${caida.org}&select=resultado`);
esperar(cerro2, "con la Rama caída un rato, la cadena igual termina");
esperar(log2.filter((l) => l.resultado === "error").length === 3, "3 procesos fallaron en la primera pasada (registrado en la bitácora)");
esperar(est2.every((p) => p.estado_consulta === "ok" && p.intentos_fallidos === 0), "tras reintentar, los 6 quedan 'Al día'");
await fetch(`${SB}/auth/v1/admin/users/${caida.usuario.id}`, { method: "DELETE", headers: H });
await rest(`organizaciones?id=eq.${caida.org}`, { method: "DELETE" });

// ---------------------------------------------------------------------
// Escenario 3: la Rama no vuelve en toda la madrugada
// ---------------------------------------------------------------------
await rest("procesos?archivado=eq.false", { method: "PATCH", body: JSON.stringify({ archivado: true }) });
const muerta = await bufeteConProcesos(2, "muerta");
await fetch(`${CPNU}/__caida?status=503&veces=100000`, { method: "POST" });
const cerro3 = await correrHastaCerrar(150);
await fetch(`${CPNU}/__caida?status=0&veces=0`, { method: "POST" });
const est3 = await rest(`procesos?organizacion_id=eq.${muerta.org}&select=estado_consulta,intentos_fallidos,error_consulta`);
esperar(cerro3, "si la Rama nunca vuelve, el robot se rinde ordenadamente y cierra el día");
esperar(est3.every((p) => p.estado_consulta === "error" && p.intentos_fallidos === 4), "quedan 'No consultado' tras 4 intentos (sin inventar datos)");
esperar(est3.every((p) => /503/.test(p.error_consulta ?? "")), "el motivo del error queda guardado");
const RESEND = process.env.RESEND_FALSO ?? "http://127.0.0.1:4449";
const correosMuerta = ((await (await fetch(`${RESEND}/__correos`)).json()) ?? []).filter((c) => c.to.includes(`muerta.${t}@prueba.co`));
esperar(
  correosMuerta.some((c) => c.subject === "Walaw · Hoy no pudimos consultar 2 de tus procesos" && c.html.includes("revísalos directamente")),
  "aunque no hubo actuaciones nuevas, le llega un correo diciendo qué procesos revisar a mano"
);
await fetch(`${SB}/auth/v1/admin/users/${muerta.usuario.id}`, { method: "DELETE", headers: H });
await rest(`organizaciones?id=eq.${muerta.org}`, { method: "DELETE" });

// ---------------------------------------------------------------------
// Escenario 4: la prueba gratis de un bufete termina en 3 días → su admin recibe el aviso
// ---------------------------------------------------------------------
await rest("procesos?archivado=eq.false", { method: "PATCH", body: JSON.stringify({ archivado: true }) });
const porVencer = await bufeteConProcesos(1, "vence");
await rest(`organizaciones?id=eq.${porVencer.org}`, {
  method: "PATCH",
  body: JSON.stringify({ fecha_fin_prueba: new Date(Date.now() + 3 * 86_400_000).toISOString() }),
});
esperar(await correrHastaCerrar(), "el robot cierra el día");
const avisoFin = ((await (await fetch(`${RESEND}/__correos`)).json()) ?? []).find(
  (c) => c.to.includes(`vence.${t}@prueba.co`) && c.subject === "Tu prueba de Walaw termina en 3 días"
);
esperar(!!avisoFin, "3 días antes de terminar la prueba, el admin recibe el aviso");
esperar(avisoFin?.html.includes("1 proceso") && avisoFin?.html.includes("Básico"), "con lo que vigiló y el plan que le sirve");
await fetch(`${SB}/auth/v1/admin/users/${porVencer.usuario.id}`, { method: "DELETE", headers: H });
await rest(`organizaciones?id=eq.${porVencer.org}`, { method: "DELETE" });

if (fallas) {
  console.log(`\n${fallas} prueba(s) fallaron`);
  process.exit(1);
}
console.log("\nTODAS LAS PRUEBAS DEL ROBOT PASARON");
