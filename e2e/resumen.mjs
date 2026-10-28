// Prueba del resumen semanal (lunes). La app debe correr con RESUMEN_SEMANAL_SIEMPRE=1
// y el Resend falso (npm run cpnu:falso).
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const BASE = process.argv[2] ?? "http://localhost:3000";
const RESEND = "http://127.0.0.1:4449";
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
const crearUsuario = async (email, meta) =>
  (await fetch(`${SB}/auth/v1/admin/users`, { method: "POST", headers: H, body: JSON.stringify({ email, password: "ClaveSegura123", email_confirm: true, user_metadata: meta }) })).json();
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
const t = Date.now().toString(36);
let fallas = 0;
const esperar = (cond, msg) => {
  console.log(cond ? "  ok " : "  FALLÓ", msg);
  if (!cond) fallas++;
};

// Solo estos procesos deben participar
await rest("procesos?id=not.is.null", { method: "PATCH", body: JSON.stringify({ archivado: true }) });
await fetch(`${RESEND}/__correos`, { method: "DELETE" });

// Bufete con Ana (admin) y Carla (abogada, invitada)
const ana = await crearUsuario(`ana.sem.${t}@prueba.co`, { nombre: "Ana Semanal", bufete: `Bufete Semanal ${t}` });
const [{ organizacion_id: org }] = await rest(`usuarios?id=eq.${ana.id}&select=organizacion_id`);
const [inv] = await rest("invitaciones", { method: "POST", body: JSON.stringify({ organizacion_id: org, email: `carla.sem.${t}@prueba.co` }) });
const carla = await crearUsuario(`carla.sem.${t}@prueba.co`, { nombre: "Carla Semanal", invitacion: inv.token });

const ahora = new Date().toISOString();
const hace60 = new Date(Date.now() - 60 * 86_400_000).toISOString().slice(0, 10);
const [p1] = await rest("procesos", {
  method: "POST",
  body: JSON.stringify([
    { organizacion_id: org, radicado: "11001310300320260000100", alias: "Ejecutivo Carla", responsable_id: carla.id, ultima_consulta: ahora, estado_consulta: "ok", intentos_fallidos: 0, fecha_ultima_actuacion: ahora.slice(0, 10) },
    { organizacion_id: org, radicado: "11001310300320260000200", alias: "Proceso Quieto", responsable_id: ana.id, ultima_consulta: ahora, estado_consulta: "ok", intentos_fallidos: 0, fecha_ultima_actuacion: hace60 },
    { organizacion_id: org, radicado: "11001310300320260000300", alias: "Proceso Caído", responsable_id: null, ultima_consulta: ahora, estado_consulta: "error", intentos_fallidos: 4, fecha_ultima_actuacion: hace60 },
  ]),
});
// Una actuación nueva detectada esta semana en el proceso de Carla
await rest("actuaciones", {
  method: "POST",
  body: JSON.stringify({ organizacion_id: org, proceso_id: p1.id, fecha: ahora.slice(0, 10), actuacion: "Auto Admite", hash: `h-${t}`, es_nueva: true }),
});

// Cierre del día (lunes simulado)
await rest("robot_ejecuciones?id=gt.0", { method: "DELETE" });
await fetch(`${BASE}/api/cron/robot`, { headers: { authorization: `Bearer ${env.CRON_SECRET}` } });
for (let i = 0; i < 60; i++) {
  await dormir(1000);
  const [c] = await rest("robot_ejecuciones?nota=eq.dia_cerrado&select=fin");
  if (c?.fin) break;
}

const correos = await (await fetch(`${RESEND}/__correos`)).json();
// (Ese mismo día también puede salir el correo diario, p. ej. con procesos "No consultado": se busca el resumen por su asunto)
const deAna = correos.find((c) => c.to.includes(ana.email) && c.subject.startsWith("Walaw · Resumen semanal"));
const deCarla = correos.find((c) => c.to.includes(`carla.sem.${t}@prueba.co`) && c.subject.startsWith("Walaw · Tu semana"));
esperar(
  correos.some((c) => c.to.includes(ana.email) && c.subject.startsWith("Walaw · Hoy no pudimos consultar")),
  "el admin también recibe el aviso del proceso que no se pudo consultar"
);
esperar(deAna?.subject === "Walaw · Resumen semanal de tu bufete", "el admin recibe el resumen del bufete");
const txt = (deAna?.html ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
esperar(/Procesos vigilados 3/.test(txt), "total de procesos vigilados");
esperar(/Actuaciones nuevas en la semana 1/.test(txt), "actuaciones nuevas de la semana");
esperar(/Sin movimiento hace más de 30 días 2/.test(txt) && txt.includes("Proceso Quieto"), "procesos quietos +30 días con su nombre");
esperar(/No consultados en la última revisión 1/.test(txt), "no consultados");
esperar(/Sin responsable asignado 1/.test(txt), "sin responsable");
esperar(/Carla Semanal 1 proceso/.test(txt), "movimiento por abogado");
esperar(deCarla?.subject === "Walaw · Tu semana: 1 proceso con movimiento", "la abogada recibe su resumen personal");
esperar((deCarla?.html ?? "").includes("Ejecutivo Carla") && !(deCarla?.html ?? "").includes("Resumen del bufete"), "la abogada no ve el resumen general");
fs.writeFileSync(path.join(CAPTURAS, "resumen-semanal.html"), deAna?.html ?? "");

// Limpieza
for (const u of [ana, carla]) await fetch(`${SB}/auth/v1/admin/users/${u.id}`, { method: "DELETE", headers: H });
await rest(`organizaciones?id=eq.${org}`, { method: "DELETE" });
if (fallas) {
  console.log(`\n${fallas} prueba(s) fallaron`);
  process.exit(1);
}
console.log("\nTODAS LAS PRUEBAS DEL RESUMEN SEMANAL PASARON");
