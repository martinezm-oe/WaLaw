import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import type { Proceso } from "@/lib/db/tipos";
import { enviarCorreosDiarios } from "@/lib/correos/diario";
import { enviarAvisosFinDePrueba } from "@/lib/correos/fin-prueba";
import { notificarAvisosPendientes } from "@/lib/push";
import { enviarResumenesSemanales, esLunesEnBogota } from "@/lib/correos/semanal";
import { actualizarProceso } from "@/lib/vigilancia";
import { hayFuentesPendientes, revisarFuentesPendientes } from "@/lib/vigilancia-fuentes";

/**
 * Robot diario de Walaw.
 *
 * Vercel (plan Hobby) corta cada función a los 60 s. Por eso el robot trabaja por "eslabones":
 * cada llamada consulta procesos durante ~45 s y, si queda trabajo, se vuelve a llamar a sí misma.
 * Los procesos se reservan en la base de datos (robot_tomar_procesos) para que dos eslabones
 * nunca consulten el mismo proceso.
 */

import { corteTarde, inicioDelDiaBogota, type Turno, ZONA } from "@/lib/robot-tiempo";

export { corteTarde, inicioDelDiaBogota, type Turno, ZONA };
const POR_LOTE = 5;
/** Tiempo mínimo que debe quedar para empezar a consultar un proceso más (si no, lo hace el siguiente eslabón) */
const MARGEN_POR_PROCESO_MS = 8_000;
const MAX_INTENTOS_DIA = 4;
/**
 * Después de esta hora (Bogotá) ya no se reintentan fallidos.
 * Mañana: toca enviar los correos. Tarde: los despachos ya cerraron; mañana se vuelve a intentar.
 */
const HORA_LIMITE_REINTENTOS: Record<Turno, { h: number; m: number }> = {
  manana: { h: 7, m: 15 },
  tarde: { h: 17, m: 30 },
};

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

export function aunSePuedeReintentar(ahora = new Date(), turno: Turno = "manana") {
  if (process.env.ROBOT_REINTENTAR_SIEMPRE === "1") return true; // solo pruebas
  const { h, m } = horaBogota(ahora);
  const limite = HORA_LIMITE_REINTENTOS[turno];
  return h < limite.h || (h === limite.h && m < limite.m);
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
  opciones: {
    eslabon: number;
    presupuestoMs?: number;
    ahora?: () => Date;
    reintentar?: boolean;
    /** "tarde" = segunda revisión del día (sin correos) */
    turno?: Turno;
    /** Solo tarde: se consultan los procesos cuya última consulta fue antes de este instante */
    corte?: Date;
    /** false en los eslabones que ya gastaron su tiempo esperando reintentos */
    fuentesComplementarias?: boolean;
    /**
     * Hora máxima (epoch ms) del eslabón. Vercel corta la función a los 60 s y, si la corta a mitad,
     * la cadena de eslabones se rompe y el robot se detiene por ese día. Ninguna consulta pasa de aquí.
     */
    limite?: number;
  }
): Promise<ResultadoEslabon> {
  const inicio = Date.now();
  const presupuesto = opciones.presupuestoMs ?? (Number(process.env.ROBOT_PRESUPUESTO_MS) || 45_000);
  const ahora = opciones.ahora ?? (() => new Date());
  const turno = opciones.turno ?? "manana";
  const reintentar = opciones.reintentar ?? aunSePuedeReintentar(ahora(), turno);
  const limite = opciones.limite ?? inicio + presupuesto + 10_000;
  const r: ResultadoEslabon = { eslabon: opciones.eslabon, procesados: 0, nuevas: 0, errores: 0, siguiente: "terminado", duracionMs: 0 };

  const { data: ejecucion } = await db
    .from("robot_ejecuciones")
    // La mañana no envía la columna (vale 'manana' por defecto): así sigue funcionando aunque falte la migración
    .insert(turno === "tarde" ? { eslabon: opciones.eslabon, turno } : { eslabon: opciones.eslabon })
    .select("id")
    .single();

  let quedaTrabajo = false;
  const corteDelTurno = turno === "tarde" ? (opciones.corte ?? corteTarde(ahora())) : inicioDelDiaBogota(ahora());
  // Se deja margen para que el último lote alcance a terminar dentro de los 60 s (y nada pasa de `limite`)
  // Si ni siquiera alcanza para un proceso (p. ej. el eslabón gastó su tiempo esperando), sigue el próximo eslabón
  if (limite - Date.now() < MARGEN_POR_PROCESO_MS) quedaTrabajo = true;
  while (Date.now() - inicio < presupuesto && limite - Date.now() >= MARGEN_POR_PROCESO_MS) {
    const { data: lote, error } = await db.rpc("robot_tomar_procesos", {
      p_limite: POR_LOTE,
      // Mañana: lo no consultado hoy. Tarde: lo no consultado desde el corte (normalmente el mediodía).
      p_inicio_dia: corteDelTurno.toISOString(),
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
    let sinTiempo = false;
    for (const [i, p] of procesos.entries()) {
      if (limite - Date.now() < MARGEN_POR_PROCESO_MS) {
        // No alcanza: se liberan los que faltan del lote para que el siguiente eslabón los tome enseguida
        await db
          .from("procesos")
          .update({ robot_reservado_hasta: null })
          .in("id", procesos.slice(i).map((x) => x.id));
        sinTiempo = true;
        break;
      }
      try {
        // Primera vez (nunca se había cargado su historial): carga completa SIN avisos,
        // si no, un proceso recién subido por Excel generaría decenas de avisos "nuevos" falsos.
        const res = await actualizarProceso(db, p, { completa: p.fecha_ultima_actuacion === null, limite });
        r.procesados++;
        r.nuevas += res.nuevas;
        if (res.estado === "error") r.errores++;
      } catch {
        r.procesados++;
        r.errores++;
      }
    }
    if (sinTiempo) break;
  }

  // Terminada la fuente principal, las complementarias (Publicaciones Procesales) con el tiempo que quede.
  // Van después para que un portal lento nunca retrase la revisión de la CPNU.
  if (!quedaTrabajo && opciones.fuentesComplementarias !== false && (Date.now() - inicio >= presupuesto || limite - Date.now() < MARGEN_POR_PROCESO_MS)) {
    // La CPNU gastó todo el tiempo: si hay Publicaciones pendientes, las hace el siguiente eslabón
    quedaTrabajo = await hayFuentesPendientes(db, corteDelTurno);
  } else if (!quedaTrabajo && opciones.fuentesComplementarias !== false) {
    const extra = await revisarFuentesPendientes(db, {
      corte: corteDelTurno,
      empezarHasta: Math.min(inicio + presupuesto, limite - MARGEN_POR_PROCESO_MS),
      // Vercel corta a los 60 s: ninguna llamada pasa del límite del eslabón
      limite,
    });
    r.procesados += extra.procesados;
    r.nuevas += extra.nuevas;
    r.errores += extra.errores;
    quedaTrabajo = extra.quedaTrabajo;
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
  // Notificación en el celular a quien la activó (si hay llaves VAPID)
  await notificarAvisosPendientes(db).catch(() => null);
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

/** ¿Ya se cerró hoy la revisión de la tarde? (para no repetirla si Vercel la lanza dos veces) */
export async function tardeYaCerrada(db: SupabaseClient, ahora = new Date()) {
  const dia = ahora.toLocaleDateString("en-CA", { timeZone: ZONA });
  const { data } = await db.from("robot_ejecuciones").select("id").eq("dia", dia).eq("nota", "tarde_cerrada").limit(1);
  return (data ?? []).length > 0;
}

/**
 * Cierre de la revisión de la tarde: una sola vez por día. NO envía correos (el plan gratis de Resend
 * da 100 al día): las actuaciones nuevas ya quedaron como avisos en la app y, como no se han enviado
 * por correo, salen en el correo diario de la mañana siguiente.
 */
export async function cerrarTarde(db: SupabaseClient): Promise<{ yaCerrada: boolean }> {
  const dia = new Date().toLocaleDateString("en-CA", { timeZone: ZONA });
  const { data, error } = await db
    .from("robot_ejecuciones")
    .insert({ dia, eslabon: -1, nota: "tarde_cerrada", turno: "tarde", fin: new Date().toISOString() })
    .select("id")
    .single();
  const yaCerrada = Boolean(error || !data);
  // La tarde no envía correos, pero sí avisa en el celular lo que encontró
  if (!yaCerrada) await notificarAvisosPendientes(db).catch(() => null);
  return { yaCerrada };
}
