/**
 * Prueba de integración: fuente principal (CPNU falso) + Publicaciones Procesales (portal falso)
 * + base de datos (Supabase LOCAL). Se salta sola si no hay un Supabase local corriendo.
 */
import fs from "node:fs";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { crearConectorCpnu } from "@/lib/fuentes/cpnu";
import { crearConectorPublicaciones } from "@/lib/fuentes/publicaciones";
import { actualizarProceso } from "@/lib/vigilancia";

import { actuacionesDeEjemplo, iniciarCpnuFalso, type EstadoFalso } from "./cpnu-falso";
import { iniciarPublicacionesFalso, publicacion, type EstadoPublicacionesFalso } from "./publicaciones-falso";

if (fs.existsSync(".env.local")) {
  for (const linea of fs.readFileSync(".env.local", "utf8").split("\n")) {
    const m = linea.match(/^([A-Z_]+)=(.*)$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
  }
}
const URL_SB = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const LLAVE = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
const esLocal = /127\.0\.0\.1|localhost/.test(URL_SB) && LLAVE !== "";

const RADICADO = "05001310300820190045000";
const DESPACHO = "050013103008";
const hace = (dias: number) => new Date(Date.now() - dias * 86_400_000).toLocaleDateString("en-CA", { timeZone: "America/Bogota" });

describe.skipIf(!esLocal)("fuentes complementarias de un proceso (Supabase local)", () => {
  const cpnu: EstadoFalso = { procesos: {}, llamadas: [] };
  const pubs: EstadoPublicacionesFalso = { despachos: {}, llamadas: [] };
  let db: SupabaseClient;
  let servidorCpnu: Awaited<ReturnType<typeof iniciarCpnuFalso>>;
  let servidorPubs: Awaited<ReturnType<typeof iniciarPublicacionesFalso>>;
  let proceso: Parameters<typeof actualizarProceso>[1];
  let adminId: string;
  const opciones = () => ({
    conector: crearConectorCpnu({ pausaMs: 0, esperaBaseMs: 10, timeoutMs: 2000 }, servidorCpnu.base),
    // Conector nuevo en cada consulta: sin caché entre pasos de la prueba
    publicaciones: crearConectorPublicaciones({ pausaMs: 0, esperaBaseMs: 10, timeoutMs: 2000, reintentos: 0 }, servidorPubs.base),
  });
  const pubsDelProceso = async () =>
    (await db.from("actuaciones").select("*").eq("proceso_id", proceso.id).eq("origen", "publicaciones").order("fecha", { ascending: false })).data!;
  const filaFuente = async () => (await db.from("proceso_fuentes").select("*").eq("proceso_id", proceso.id).single()).data!;
  const avisos = async () => (await db.from("notificaciones").select("id", { count: "exact", head: true }).eq("proceso_id", proceso.id)).count;

  beforeAll(async () => {
    servidorCpnu = await iniciarCpnuFalso(cpnu);
    servidorPubs = await iniciarPublicacionesFalso(pubs);
    cpnu.procesos[RADICADO] = { idProceso: 1, despacho: "JUZGADO DE PRUEBA", actuaciones: actuacionesDeEjemplo(5) };
    pubs.despachos[DESPACHO] = [
      publicacion(hace(2), ["estado.pdf", "2019-00450 Auto Fija Fecha.pdf", "2020-00001 Otro proceso.pdf"]),
      publicacion(hace(9), ["2019-00450 Auto Requiere.pdf"]),
      publicacion(hace(40), ["2019-00450 Muy viejo.pdf"]),
    ];
    db = createClient(URL_SB, LLAVE, { auth: { persistSession: false } });
    const { data: u, error } = await db.auth.admin.createUser({
      email: `fuentes.${Date.now()}@prueba.co`,
      password: "ClaveSegura123",
      email_confirm: true,
      user_metadata: { nombre: "Admin Fuentes", bufete: "Bufete Fuentes" },
    });
    if (error) throw error;
    adminId = u.user!.id;
    const { data: perfil } = await db.from("usuarios").select("organizacion_id").eq("id", adminId).single();
    const { data: p, error: e2 } = await db.from("procesos").insert({ organizacion_id: perfil!.organizacion_id, radicado: RADICADO }).select("*").single();
    if (e2) throw e2;
    proceso = p;
    await actualizarProceso(db, proceso, { completa: true, ...opciones() });
    proceso = (await db.from("procesos").select("*").eq("id", proceso.id).single()).data!;
  });

  afterAll(async () => {
    await servidorCpnu?.cerrar();
    await servidorPubs?.cerrar();
    if (adminId) await db.auth.admin.deleteUser(adminId);
  });

  it("sin la fuente activada no se consulta Publicaciones", async () => {
    pubs.llamadas = [];
    await actualizarProceso(db, proceso, opciones());
    expect(pubs.llamadas).toHaveLength(0);
    expect(await pubsDelProceso()).toHaveLength(0);
  });

  it("primera revisión: trae lo de los últimos días como historial, sin avisos", async () => {
    await db.from("proceso_fuentes").insert({ proceso_id: proceso.id, fuente: "publicaciones" });
    const r = await actualizarProceso(db, proceso, opciones());
    expect(r).toMatchObject({ estado: "ok", nuevas: 0 });
    const lista = await pubsDelProceso();
    expect(lista.map((a) => a.actuacion)).toEqual(["Auto fija fecha", "Auto requiere"]); // la de hace 40 días no
    expect(lista.every((a) => !a.es_nueva && a.con_documentos && a.enlace.startsWith("https://publicacionesprocesales."))).toBe(true);
    expect(await avisos()).toBe(0);
    const f = await filaFuente();
    expect(f.estado_consulta).toBe("ok");
    expect(f.ultima_consulta).not.toBeNull();
    // Las actuaciones de la fuente principal siguen intactas
    const { count } = await db.from("actuaciones").select("id", { count: "exact", head: true }).eq("proceso_id", proceso.id).is("origen", null);
    expect(count).toBe(5);
  });

  it("documento nuevo publicado: se guarda una vez y avisa", async () => {
    pubs.despachos[DESPACHO].unshift(publicacion(hace(0), ["2019-00450 Sentencia Primera Instancia.pdf"]));
    const r = await actualizarProceso(db, proceso, opciones());
    expect(r).toMatchObject({ estado: "ok", nuevas: 1 });
    const [nueva] = await pubsDelProceso();
    expect(nueva).toMatchObject({ actuacion: "Sentencia primera instancia", es_nueva: true, fecha: hace(0) });
    expect(await avisos()).toBe(1);
    expect((await db.from("procesos").select("ultimo_cambio").eq("id", proceso.id).single()).data!.ultimo_cambio).not.toBeNull();

    // Repetir no duplica ni vuelve a avisar
    await actualizarProceso(db, proceso, opciones());
    expect(await pubsDelProceso()).toHaveLength(3);
    expect(await avisos()).toBe(1);
  });

  it("Publicaciones caída: el proceso sigue consultado (la principal respondió) y el error queda registrado", async () => {
    pubs.forzarStatus = 503;
    const r = await actualizarProceso(db, proceso, opciones());
    pubs.forzarStatus = undefined;
    expect(r.estado).toBe("ok");
    expect((await db.from("procesos").select("estado_consulta").eq("id", proceso.id).single()).data!.estado_consulta).toBe("ok");
    const f = await filaFuente();
    expect(f.estado_consulta).toBe("error");
    expect(f.error_consulta).toMatch(/503/);
    const { data: log } = await db.from("consultas_log").select("resultado").eq("proceso_id", proceso.id).eq("fuente", "publicaciones");
    expect(log!.map((l) => l.resultado)).toContain("error");
    expect(await pubsDelProceso()).toHaveLength(3);
  });

  it("desactivada: deja de consultarse y el historial se conserva", async () => {
    await db.from("proceso_fuentes").update({ activa: false }).eq("proceso_id", proceso.id);
    pubs.llamadas = [];
    await actualizarProceso(db, proceso, opciones());
    expect(pubs.llamadas).toHaveLength(0);
    expect(await pubsDelProceso()).toHaveLength(3);
  });
});
