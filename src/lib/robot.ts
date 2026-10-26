import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import type { Proceso } from "@/lib/db/tipos";
import { actualizarProceso } from "@/lib/vigilancia";

/**
 * Robot diario de Walaw.
 *
 * Vercel (plan Hobby) corta cada función a los 60 s. Por eso el robot trabaja por "eslabones":
 * cada llamada consulta procesos durante ~45 s y, si queda trabajo, se vuelve a llamar a sí misma.
 * Los procesos se reservan en la base de datos (robot_tomar_procesos) para que dos eslabones
 * nunca consulten el mismo proceso.
 */

export const ZONA = "America/Bogota";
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

/** Medianoche de hoy en Bogotá, como instante UTC. */
export function inicioDelDiaBogota(ahora = new Date()) {
  const dia = ahora.toLocaleDateString("en-CA", { timeZone: ZONA }); // AAAA-MM-DD
  return new Date(`${dia}T00:00:00-05:00`); // Colombia no tiene horario de verano
}

export function horaBogota(ahora = new Date()) {
  const [h, m] = ahora.toLocaleTimeString("en-GB", { timeZone: ZONA, hour12: false }).split(":").map(Number);
  return { h, m };
}

export function aunSePuedeReintentar(ahora = new Date()) {
  if (process.env.ROBOT_REINTENTAR_SIEMPRE === "1") return true; // solo pruebas
  const { h, m } = horaBogota(ahora);
  return h < HORA_LIMITE_REINTENTOS.h || (h === HORA_LIMITE_REINTENTOS.h && m < HORA_LIMITE_REINTENTOS.m);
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
        const res = await actualizarProceso(db, p);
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
 * Cierre del día: se ejecuta una sola vez por día cuando el robot termina.
 * Aquí se enviarán los correos diarios (feature/notificaciones).
 */
export async function cerrarDia(db: SupabaseClient): Promise<{ yaCerrado: boolean }> {
  const dia = new Date().toLocaleDateString("en-CA", { timeZone: ZONA });
  // Índice único: si dos cadenas llegan al cierre a la vez, solo una lo logra
  const { error } = await db
    .from("robot_ejecuciones")
    .insert({ dia, eslabon: -1, fin: new Date().toISOString(), nota: "dia_cerrado" });
  if (error) return { yaCerrado: true };
  return { yaCerrado: false };
}
