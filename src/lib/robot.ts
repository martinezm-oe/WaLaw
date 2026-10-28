import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import type { Proceso } from "@/lib/db/tipos";
import { enviarCorreosDiarios } from "@/lib/correos/diario";
import { enviarAvisosFinDePrueba } from "@/lib/correos/fin-prueba";
import { enviarResumenesSemanales, esLunesEnBogota } from "@/lib/correos/semanal";
import { actualizarProceso } from "@/lib/vigilancia";

/**
 * Robot diario de Walaw.
 *
 * Vercel (plan Hobby) corta cada función a los 60 s. Por eso el robot trabaja por "eslabones":
 * cada llamada consulta procesos durante ~45 s y, si queda trabajo, se vuelve a llamar a sí misma.
 * Los procesos se reservan en la base de datos (robot_tomar_procesos) para que dos eslabones
 * nunca consulten el mismo proceso.
 */

import { inicioDelDiaBogota, ZONA } from "@/lib/robot-tiempo";

export { inicioDelDiaBogota, ZONA };
const POR_LOTE = 5;
const MAX_INTENTOS_DIA = 4;
/** Después de esta hora (Bogotá) ya no se reintentan fallidos: toca enviar los correos */
const HORA_LIMITE_REINTENTOS = { h: 7, m: 15 };

export type ResultadoEslabon = {
  eslabon: number;
  procesados: number;
  nuevas: number;
  errores: number;
  /** "seguir" = queda trabajo; "esperar" = solo quedan reintentos en espera; "terminado" = día cerrado */
  siguiente: "seguir" | "esperar" | "terminado";
  duracionMs: number;
};

export function horaBogota(ahora = new Date()) {
  const [h, m] = ahora.toLocaleTimeString("en-GB", { timeZone: ZONA, hour12: false }).split(":").map(Number);
  return { h, m };
}

export function aunSePuedeReintentar(ahora = new Date()) {
  if (process.env.ROBOT_REINTENTAR_SIEMPRE === "1") return true; // solo pruebas
  const { h, m } = horaBogota(ahora);
  return h < HORA_LIMITE_REINTENTOS.h || (h === HORA_LIMITE_REINTENTOS.h && m < HORA_LIMITE_REINTENTOS.m);
}

/** A esta hora (Bogotá) salen los correos aunque el robot no haya terminado: deben llegar antes de las 8:00. */
const HORA_CORREOS = { h: 7, m: 40 };

export function yaEsHoraDeLosCorreos(ahora = new Date()) {
  // Solo pruebas: "HH:MM" (con "24:00" nunca llega la hora y el día se cierra al terminar, como siempre)
  const forzada = process.env.ROBOT_HORA_CORREOS;
  const [hl, ml] = forzada ? forzada.split(":").map(Number) : [HORA_CORREOS.h, HORA_CORREOS.m];
  const { h, m } = horaBogota(ahora);
  return h > hl || (h === hl && m >= ml);
}

export async function correrEslabon(
  db: SupabaseClient,
  opciones: { eslabon: number; presupuestoMs?: number; ahora?: () => Date; reintentar?: boolean }
): Promise<ResultadoEslabon> {
  const inicio = Date.now();
  const presupuesto = opciones.presupuestoMs ?? (Number(process.env.ROBOT_PRESUPUESTO_MS) || 45_000);
  const ahora = opciones.ahora ?? (() => new Date());
  const reintentar = opciones.reintentar ?? aunSePuedeReintentar(ahora());
  const r: ResultadoEslabon = { eslabon: opciones.eslabon, procesados: 0, nuevas: 0, errores: 0, siguiente: "terminado", duracionMs: 0 };

  const { data: ejecucion } = await db
    .from("robot_ejecuciones")
    .insert({ eslabon: opciones.eslabon })
    .select("id")
    .single();

  let quedaTrabajo = false;
  // Se deja margen (~12 s) para que el último lote alcance a terminar dentro de los 60 s
  while (Date.now() - inicio < presupuesto) {
    const { data: lote, error } = await db.rpc("robot_tomar_procesos", {
      p_limite: POR_LOTE,
      p_inicio_dia: inicioDelDiaBogota(ahora()).toISOString(),
      p_reintentar: reintentar,
      p_max_intentos: MAX_INTENTOS_DIA,
      // Solo en pruebas se acorta la espera entre reintentos
      p_segundos_entre_intentos: Number(process.env.ROBOT_SEGUNDOS_REINTENTO) || 600,
    });
    if (error) throw new Error(`No se pudieron tomar procesos: ${error.message}`);
    const procesos = (lote ?? []) as Proceso[];
    if (procesos.length === 0) {
      quedaTrabajo = false;
      break;
    }
    quedaTrabajo = true;
    for (const p of procesos) {
      try {
        // Primera vez (nunca se había cargado su historial): carga completa SIN avisos,
        // si no, un proceso recién subido por Excel generaría decenas de avisos "nuevos" falsos.
        const res = await actualizarProceso(db, p, { completa: p.fecha_ultima_actuacion === null });
        r.procesados++;
        r.nuevas += res.nuevas;
        if (res.estado === "error") r.errores++;
      } catch {
        r.procesados++;
        r.errores++;
      }
    }
  }

  if (quedaTrabajo) {
    r.siguiente = "seguir";
  } else if (reintentar) {
    // ¿Hay fallidos esperando sus 10 minutos para reintentar?
    const { data: enEspera } = await db.rpc("robot_reintentos_en_espera", { p_max_intentos: MAX_INTENTOS_DIA });
    r.siguiente = (enEspera ?? 0) > 0 ? "esperar" : "terminado";
  }

  r.duracionMs = Date.now() - inicio;
  if (ejecucion) {
    await db
      .from("robot_ejecuciones")
      .update({ fin: new Date().toISOString(), procesados: r.procesados, nuevas: r.nuevas, errores: r.errores, nota: r.siguiente })
      .eq("id", ejecucion.id);
  }
  return r;
}

/**
 * Cierre del día: una sola vez por día (índice único en la base de datos) cuando el robot termina.
 * Envía el correo diario a cada abogado con sus procesos que cambiaron.
 */
export async function cerrarDia(db: SupabaseClient): Promise<{ yaCerrado: boolean; correos?: Awaited<ReturnType<typeof enviarCorreosDiarios>> }> {
  const dia = new Date().toLocaleDateString("en-CA", { timeZone: ZONA });
  const { data: cierre, error } = await db
    .from("robot_ejecuciones")
    .insert({ dia, eslabon: -1, nota: "dia_cerrado" })
    .select("id")
    .single();
  if (error || !cierre) return { yaCerrado: true };

  const correos = await enviarCorreosDiarios(db);
  // Los lunes, además, el resumen semanal (mismo cron: Vercel Hobby solo permite uno al día)
  const semanal = esLunesEnBogota() ? await enviarResumenesSemanales(db) : null;
  // Avisos de fin de la prueba gratis (3 días antes, el día y el día siguiente)
  const finPrueba = await enviarAvisosFinDePrueba(db);
  await db
    .from("robot_ejecuciones")
    .update({
      fin: new Date().toISOString(),
      procesados: correos.enviados + (semanal?.enviados ?? 0) + finPrueba.enviados,
      nuevas: correos.avisos,
      errores: correos.error || semanal?.error || finPrueba.error ? 1 : 0,
    })
    .eq("id", cierre.id);
  return { yaCerrado: false, correos };
}
