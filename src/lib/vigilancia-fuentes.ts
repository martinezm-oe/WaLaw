import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import type { FuenteComplementaria, Proceso, ProcesoFuente } from "@/lib/db/tipos";
import {
  conectorPublicaciones,
  type ConectorPublicaciones,
  DIAS_DIARIO,
  DIAS_INICIAL,
} from "@/lib/fuentes/publicaciones";
import { crearAvisos } from "@/lib/vigilancia";

/**
 * Fuentes COMPLEMENTARIAS de un proceso (tabla proceso_fuentes). Hoy: Publicaciones Procesales.
 *
 * Van APARTE de la fuente principal: el portal de Publicaciones a veces tarda más de un minuto, y eso
 * nunca debe frenar la revisión de la CPNU. El robot las revisa cuando termina con la CPNU
 * (revisarFuentesPendientes) y el abogado puede revisarlas al activarlas o con "Consultar ahora".
 *
 * Los hallazgos se guardan como actuaciones con `origen` y `enlace`, sin duplicar (huella "pub:<documento>").
 * Si la fuente complementaria falla, el proceso NO queda "no consultado": el error queda en su fila de
 * proceso_fuentes y en consultas_log.
 */

export type FilaFuente = Pick<ProcesoFuente, "id" | "fuente" | "ultima_consulta"> &
  Pick<Proceso, "organizacion_id" | "radicado" | "responsable_id"> & { proceso_id: string };

export type OpcionesFuentes = {
  /** Conector inyectado (pruebas) */
  publicaciones?: ConectorPublicaciones;
  /** Fecha de hoy AAAA-MM-DD (pruebas) */
  hoy?: string;
  /** epoch ms: hora máxima para terminar (límite de 60 s de Vercel) */
  limite?: number;
};

/** "sin_tiempo": no alcanzó a preguntar (límite del eslabón); no cuenta como intento */
export type ResultadoFuente = { estado: "ok" | "error" | "sin_tiempo"; nuevas: number };

/** Revisa UNA fuente complementaria de un proceso y guarda el resultado. */
export async function revisarFuente(db: SupabaseClient, fila: FilaFuente, opciones: OpcionesFuentes = {}): Promise<ResultadoFuente> {
  if (fila.fuente !== "publicaciones") return { estado: "ok", nuevas: 0 };
  // Primera vez: se traen las publicaciones recientes SIN avisos (no son "nuevas" para el abogado)
  const inicial = fila.ultima_consulta === null;
  const conector = opciones.publicaciones ?? conectorPublicaciones();
  const r = await conector.consultarRadicado(fila.radicado, {
    dias: inicial ? DIAS_INICIAL : DIAS_DIARIO,
    hoy: opciones.hoy,
    limite: opciones.limite,
  });
  const ahora = new Date().toISOString();
  if (r.estado === "error" && r.sinTiempo) {
    // No se alcanzó a preguntar nada: se libera para que la tome el siguiente eslabón
    await db.from("proceso_fuentes").update({ ultimo_intento: null }).eq("id", fila.id);
    return { estado: "sin_tiempo", nuevas: 0 };
  }

  let insertadas: string[] = [];
  if (r.estado === "ok" && r.hallazgos.length > 0) {
    const { data, error } = await db
      .from("actuaciones")
      .upsert(
        r.hallazgos.map((h) => ({
          organizacion_id: fila.organizacion_id,
          proceso_id: fila.proceso_id,
          fecha: h.fecha,
          actuacion: h.actuacion,
          anotacion: h.anotacion,
          con_documentos: true,
          hash: h.hash,
          origen: "publicaciones",
          enlace: h.enlace,
          es_nueva: !inicial,
        })),
        { onConflict: "proceso_id,hash", ignoreDuplicates: true }
      )
      .select("id");
    if (error) throw new Error(`No se pudieron guardar las publicaciones: ${error.message}`);
    insertadas = (data ?? []).map((f) => f.id as string);
  }
  const nuevas = inicial ? 0 : insertadas.length;

  await Promise.all([
    db
      .from("proceso_fuentes")
      .update(
        r.estado === "ok"
          ? { estado_consulta: "ok", error_consulta: null, ultima_consulta: ahora, ultimo_intento: ahora }
          : // Si nunca se ha consultado bien, la última consulta sigue vacía: la próxima vuelve a ser "inicial"
            { estado_consulta: "error", error_consulta: r.error, ultimo_intento: ahora, ...(inicial ? {} : { ultima_consulta: ahora }) }
      )
      .eq("id", fila.id),
    db.from("consultas_log").insert({
      organizacion_id: fila.organizacion_id,
      proceso_id: fila.proceso_id,
      fuente: fila.fuente,
      resultado: r.estado,
      error: r.estado === "error" ? r.error : null,
      duracion_ms: r.duracionMs,
      actuaciones_nuevas: nuevas,
    }),
  ]);

  if (nuevas > 0) {
    await db.from("procesos").update({ ultimo_cambio: ahora }).eq("id", fila.proceso_id);
    await crearAvisos(db, { id: fila.proceso_id, organizacion_id: fila.organizacion_id, responsable_id: fila.responsable_id }, insertadas);
  }
  return { estado: r.estado, nuevas };
}

/** Revisa las fuentes complementarias ACTIVAS de un proceso (al activarlas o con "Consultar ahora"). */
export async function actualizarFuentesComplementarias(
  db: SupabaseClient,
  proceso: Pick<Proceso, "id" | "organizacion_id" | "radicado" | "responsable_id">,
  opciones: OpcionesFuentes & { soloFuente?: FuenteComplementaria } = {}
): Promise<{ nuevas: number; errores: number }> {
  const total = { nuevas: 0, errores: 0 };
  let consulta = db.from("proceso_fuentes").select("id, fuente, ultima_consulta").eq("proceso_id", proceso.id).eq("activa", true);
  if (opciones.soloFuente) consulta = consulta.eq("fuente", opciones.soloFuente);
  const { data, error } = await consulta;
  // Si la tabla aún no existe (migración pendiente) no hay nada que hacer
  if (error || !data?.length) return total;
  for (const f of data as Pick<ProcesoFuente, "id" | "fuente" | "ultima_consulta">[]) {
    const r = await revisarFuente(
      db,
      { ...f, proceso_id: proceso.id, organizacion_id: proceso.organizacion_id, radicado: proceso.radicado, responsable_id: proceso.responsable_id },
      opciones
    );
    total.nuevas += r.nuevas;
    if (r.estado !== "ok") total.errores++;
  }
  return total;
}

/**
 * Robot: revisa las fuentes complementarias que no se han intentado desde `corte` (inicio del día o
 * el mediodía en la tarde). Cada fila se intenta UNA vez por revisión (si el portal falla, se vuelve
 * en la siguiente). Devuelve si quedó trabajo para el siguiente eslabón.
 */
export async function revisarFuentesPendientes(
  db: SupabaseClient,
  opciones: { corte: Date; empezarHasta: number; limite: number; publicaciones?: ConectorPublicaciones; hoy?: string }
): Promise<{ procesados: number; nuevas: number; errores: number; quedaTrabajo: boolean }> {
  const r = { procesados: 0, nuevas: 0, errores: 0, quedaTrabajo: false };
  while (Date.now() < opciones.empezarHasta) {
    const { data, error } = await db.rpc("robot_tomar_fuentes", { p_limite: 1, p_corte: opciones.corte.toISOString() });
    // Sin la migración (o sin filas) no hay nada que hacer
    if (error || !data?.length) return r;
    for (const fila of data as FilaFuente[]) {
      try {
        const res = await revisarFuente(db, fila, { publicaciones: opciones.publicaciones, hoy: opciones.hoy, limite: opciones.limite });
        if (res.estado === "sin_tiempo") return { ...r, quedaTrabajo: true };
        r.nuevas += res.nuevas;
        if (res.estado === "error") r.errores++;
      } catch {
        r.errores++;
      }
      r.procesados++;
    }
  }
  // Se acabó el tiempo de este eslabón: ¿queda algo para el siguiente?
  r.quedaTrabajo = await hayFuentesPendientes(db, opciones.corte);
  return r;
}

/** ¿Quedan fuentes complementarias sin intentar desde `corte`? (si falla la consulta, se asume que no) */
export async function hayFuentesPendientes(db: SupabaseClient, corte: Date) {
  const { data, error } = await db.rpc("robot_fuentes_pendientes", { p_corte: corte.toISOString() });
  return !error && (data ?? 0) > 0;
}
