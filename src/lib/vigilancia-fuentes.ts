import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import type { FuenteComplementaria, Proceso, ProcesoFuente } from "@/lib/db/tipos";
import {
  conectorPublicaciones,
  type ConectorPublicaciones,
  DIAS_DIARIO,
  DIAS_INICIAL,
} from "@/lib/fuentes/publicaciones";

/**
 * Fuentes COMPLEMENTARIAS de un proceso (tabla proceso_fuentes). Hoy: Publicaciones Procesales.
 * Se consultan después de la fuente principal y guardan sus hallazgos como actuaciones con
 * `origen` y `enlace`, sin duplicar (huella "pub:<documento>").
 * Si la fuente complementaria falla, el proceso NO queda "no consultado" (eso lo decide la
 * principal): el error queda en la fila de proceso_fuentes y en consultas_log.
 */

export type ResultadoComplementarias = {
  nuevas: number;
  /** Ids de las actuaciones nuevas (para crear avisos) */
  insertadas: string[];
  errores: number;
};

type ProcesoMinimo = Pick<Proceso, "id" | "organizacion_id" | "radicado">;

export async function actualizarFuentesComplementarias(
  db: SupabaseClient,
  proceso: ProcesoMinimo,
  opciones: { soloFuente?: FuenteComplementaria; publicaciones?: ConectorPublicaciones; hoy?: string } = {}
): Promise<ResultadoComplementarias> {
  const total: ResultadoComplementarias = { nuevas: 0, insertadas: [], errores: 0 };
  let consulta = db.from("proceso_fuentes").select("*").eq("proceso_id", proceso.id).eq("activa", true);
  if (opciones.soloFuente) consulta = consulta.eq("fuente", opciones.soloFuente);
  const { data, error } = await consulta;
  // Si la tabla aún no existe (migración pendiente) se sigue como antes, solo con la fuente principal
  if (error || !data?.length) return total;

  for (const fila of data as ProcesoFuente[]) {
    if (fila.fuente !== "publicaciones") continue;
    // Primera vez: se traen las publicaciones recientes SIN avisos (no son "nuevas" para el abogado)
    const inicial = fila.ultima_consulta === null;
    const conector = opciones.publicaciones ?? conectorPublicaciones();
    const r = await conector.consultarRadicado(proceso.radicado, { dias: inicial ? DIAS_INICIAL : DIAS_DIARIO, hoy: opciones.hoy });
    const ahora = new Date().toISOString();

    let insertadas: string[] = [];
    if (r.estado === "ok" && r.hallazgos.length > 0) {
      const { data: filas, error: errorInsertar } = await db
        .from("actuaciones")
        .upsert(
          r.hallazgos.map((h) => ({
            organizacion_id: proceso.organizacion_id,
            proceso_id: proceso.id,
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
      if (errorInsertar) throw new Error(`No se pudieron guardar las publicaciones: ${errorInsertar.message}`);
      insertadas = (filas ?? []).map((f) => f.id as string);
    }
    const nuevas = inicial ? 0 : insertadas.length;

    await Promise.all([
      db
        .from("proceso_fuentes")
        .update(
          r.estado === "ok"
            ? { estado_consulta: "ok", error_consulta: null, ultima_consulta: ahora }
            : // Si nunca se ha consultado bien, se deja la última consulta vacía: la próxima vuelve a ser "inicial"
              { estado_consulta: "error", error_consulta: r.error, ...(inicial ? {} : { ultima_consulta: ahora }) }
        )
        .eq("id", fila.id),
      db.from("consultas_log").insert({
        organizacion_id: proceso.organizacion_id,
        proceso_id: proceso.id,
        fuente: "publicaciones",
        resultado: r.estado === "ok" ? "ok" : "error",
        error: r.estado === "error" ? r.error : null,
        duracion_ms: r.duracionMs,
        actuaciones_nuevas: nuevas,
      }),
    ]);

    if (r.estado === "error") total.errores++;
    total.nuevas += nuevas;
    if (!inicial) total.insertadas.push(...insertadas);
  }
  return total;
}
