/**
 * Prueba de integración: conector (CPNU falso) + base de datos (Supabase LOCAL).
 * Se salta sola si no hay un Supabase local corriendo (npx supabase start).
 */
import fs from "node:fs";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { crearConectorCpnu } from "@/lib/fuentes/cpnu";
import { actualizarProceso } from "@/lib/vigilancia";

import { actuacionesDeEjemplo, iniciarCpnuFalso, type EstadoFalso } from "./cpnu-falso";

// Next no carga .env.local en modo prueba: se lee a mano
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
const estado: EstadoFalso = { procesos: {}, llamadas: [] };

describe.skipIf(!esLocal)("vigilancia de un proceso (Supabase local)", () => {
  let db: SupabaseClient;
  let servidor: Awaited<ReturnType<typeof iniciarCpnuFalso>>;
  let proceso: Parameters<typeof actualizarProceso>[1];
  let adminId: string;
  const conector = () => crearConectorCpnu({ pausaMs: 0, esperaBaseMs: 10, timeoutMs: 2000 }, servidor.base);
  const leerProceso = async () => (await db.from("procesos").select("*").eq("id", proceso.id).single()).data!;

  beforeAll(async () => {
    servidor = await iniciarCpnuFalso(estado);
    estado.procesos[RADICADO] = { idProceso: 1, despacho: "JUZGADO DE PRUEBA", actuaciones: actuacionesDeEjemplo(50) };
    db = createClient(URL_SB, LLAVE, { auth: { persistSession: false } });

    const { data: u, error } = await db.auth.admin.createUser({
      email: `vigilancia.${Date.now()}@prueba.co`,
      password: "ClaveSegura123",
      email_confirm: true,
      user_metadata: { nombre: "Admin Prueba", bufete: "Bufete Vigilancia" },
    });
    if (error) throw error;
    adminId = u.user!.id;
    const { data: perfil } = await db.from("usuarios").select("organizacion_id").eq("id", adminId).single();
    const { data: p, error: e2 } = await db
      .from("procesos")
      .insert({ organizacion_id: perfil!.organizacion_id, radicado: RADICADO })
      .select("*")
      .single();
    if (e2) throw e2;
    proceso = p;
  });

  afterAll(async () => {
    await servidor?.cerrar();
    if (adminId) await db.auth.admin.deleteUser(adminId);
  });

  it("primera consulta: guarda todo el historial sin generar avisos", async () => {
    const r = await actualizarProceso(db, proceso, { completa: true, conector: conector() });
    expect(r).toMatchObject({ estado: "ok", nuevas: 0 });
    const { count } = await db.from("actuaciones").select("id", { count: "exact", head: true }).eq("proceso_id", proceso.id);
    expect(count).toBe(50);
    const p = await leerProceso();
    expect(p.estado_consulta).toBe("ok");
    expect(p.despacho).toBe("JUZGADO DE PRUEBA");
    expect(p.fecha_ultima_actuacion).toBe("2026-07-22");
    expect(p.ultimo_cambio).toBeNull();
    const { count: avisos } = await db.from("notificaciones").select("id", { count: "exact", head: true }).eq("proceso_id", proceso.id);
    expect(avisos).toBe(0);
    proceso = p;
  });

  it("sin cambios en la Rama: no duplica nada", async () => {
    const r = await actualizarProceso(db, proceso, { conector: conector() });
    expect(r).toMatchObject({ estado: "ok", nuevas: 0 });
    const { count } = await db.from("actuaciones").select("id", { count: "exact", head: true }).eq("proceso_id", proceso.id);
    expect(count).toBe(50);
  });

  it("actuación nueva: se guarda una vez y avisa al administrador", async () => {
    estado.procesos[RADICADO].actuaciones.unshift({ fechaActuacion: "2026-07-25", actuacion: "Auto Admite", anotacion: "demanda admitida" });
    const r = await actualizarProceso(db, proceso, { conector: conector() });
    expect(r).toMatchObject({ estado: "ok", nuevas: 1 });
    const { data: avisos } = await db.from("notificaciones").select("*, actuacion:actuaciones(actuacion)").eq("proceso_id", proceso.id);
    expect(avisos).toHaveLength(1);
    expect(avisos![0].usuario_id).toBe(adminId);
    expect(avisos![0].actuacion.actuacion).toBe("Auto Admite");
    const actualizado = await leerProceso();
    expect(actualizado.fecha_ultima_actuacion).toBe("2026-07-25");
    expect(actualizado.ultimo_cambio).not.toBeNull();
    proceso = actualizado;

    // Repetir la consulta no duplica ni vuelve a avisar
    await actualizarProceso(db, { ...proceso, fecha_ultima_actuacion: "2026-01-01" }, { conector: conector() });
    const { count } = await db.from("notificaciones").select("id", { count: "exact", head: true }).eq("proceso_id", proceso.id);
    expect(count).toBe(1);
  });

  it("Rama caída: queda como 'error' (no consultado), cuenta el intento y lo registra", async () => {
    estado.forzarStatus = 502;
    const r = await actualizarProceso(db, proceso, { conector: conector() });
    estado.forzarStatus = undefined;
    expect(r.estado).toBe("error");
    const p = await leerProceso();
    expect(p.estado_consulta).toBe("error");
    expect(p.intentos_fallidos).toBe(1);
    expect(p.error_consulta).toMatch(/502/);
    // Los datos anteriores NO se borran
    expect(p.despacho).toBe("JUZGADO DE PRUEBA");
    const { data: log } = await db.from("consultas_log").select("resultado").eq("proceso_id", proceso.id).order("id");
    expect(log!.map((l) => l.resultado)).toContain("error");
  });
});
