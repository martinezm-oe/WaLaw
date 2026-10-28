import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import type { Proceso } from "@/lib/db/tipos";
import { conectorPara } from "@/lib/fuentes";
import type { ConectorPublicaciones } from "@/lib/fuentes/publicaciones";
import type { Conector } from "@/lib/fuentes/tipos";
import { actualizarFuentesComplementarias } from "@/lib/vigilancia-fuentes";

export type ResumenActualizacion = {
  procesoId: string;
  estado: Proceso["estado_consulta"];
  nuevas: number;
  error?: string;
};

type Opciones = {
  /** Primera consulta: trae todas las actuaciones y NO genera avisos (no son "nuevas"). */
  completa?: boolean;
  /** Permite inyectar un conector (pruebas). */
  conector?: Conector;
  /** Permite inyectar el conector de Publicaciones Procesales (pruebas). */
  publicaciones?: ConectorPublicaciones;
};

type ProcesoAConsultar = Pick<Proceso, "id" | "organizacion_id" | "radicado" | "fuente" | "fecha_ultima_actuacion" | "responsable_id" | "intentos_fallidos">;

/**
 * Consulta un proceso en su fuente y guarda el resultado.
 * Usa un cliente con llave de servicio (el robot escribe actuaciones y avisos).
 * Nunca inventa datos: si la fuente falla, el proceso queda en estado "error" (no consultado).
 */
export async function actualizarProceso(db: SupabaseClient, proceso: ProcesoAConsultar, opciones: Opciones = {}): Promise<ResumenActualizacion> {
  const principal = await actualizarFuentePrincipal(db, proceso, opciones);

  // Fuentes complementarias activas (Publicaciones Procesales…). Su falla nunca tumba la consulta principal.
  try {
    const extra = await actualizarFuentesComplementarias(db, proceso, { publicaciones: opciones.publicaciones });
    if (extra.nuevas > 0) {
      await db.from("procesos").update({ ultimo_cambio: new Date().toISOString() }).eq("id", proceso.id);
      await crearAvisos(db, proceso, extra.insertadas);
      return { ...principal, nuevas: principal.nuevas + extra.nuevas };
    }
  } catch {
    // queda registrado en proceso_fuentes / consultas_log cuando es posible
  }
  return principal;
}

async function actualizarFuentePrincipal(db: SupabaseClient, proceso: ProcesoAConsultar, opciones: Opciones): Promise<ResumenActualizacion> {
  const conector = opciones.conector ?? conectorPara(proceso.fuente);
  const ahora = new Date().toISOString();
  const r = await conector.consultarProceso(proceso.radicado, {
    completa: opciones.completa,
    fechaUltimaConocida: opciones.completa ? null : proceso.fecha_ultima_actuacion,
  });

  const registrar = (resultado: "ok" | "error" | "no_encontrado", nuevas = 0, error?: string) =>
    db.from("consultas_log").insert({
      organizacion_id: proceso.organizacion_id,
      proceso_id: proceso.id,
      fuente: proceso.fuente,
      resultado,
      error: error ?? null,
      duracion_ms: r.duracionMs,
      actuaciones_nuevas: nuevas,
    });

  if (r.estado === "error") {
    await Promise.all([
      db
        .from("procesos")
        .update({
          estado_consulta: "error",
          error_consulta: r.error,
          intentos_fallidos: proceso.intentos_fallidos + 1,
          ultima_consulta: ahora,
          robot_reservado_hasta: null,
        })
        .eq("id", proceso.id),
      registrar("error", 0, r.error),
    ]);
    return { procesoId: proceso.id, estado: "error", nuevas: 0, error: r.error };
  }

  if (r.estado === "no_encontrado") {
    await Promise.all([
      db
        .from("procesos")
        .update({
          estado_consulta: "no_encontrado",
          error_consulta: "La fuente no tiene un proceso con este radicado.",
          intentos_fallidos: 0,
          ultima_consulta: ahora,
          robot_reservado_hasta: null,
        })
        .eq("id", proceso.id),
      registrar("no_encontrado"),
    ]);
    return { procesoId: proceso.id, estado: "no_encontrado", nuevas: 0 };
  }

  // Guardar actuaciones (las repetidas se ignoran gracias a la huella única)
  let insertadas: { id: string }[] = [];
  if (r.actuaciones.length > 0) {
    const filas = r.actuaciones.map((a) => ({
      organizacion_id: proceso.organizacion_id,
      proceso_id: proceso.id,
      fecha: a.fecha,
      actuacion: a.actuacion,
      anotacion: a.anotacion,
      fecha_inicio_termino: a.fechaInicioTermino,
      fecha_fin_termino: a.fechaFinTermino,
      fecha_registro: a.fechaRegistro,
      con_documentos: a.conDocumentos,
      id_fuente: a.idFuente,
      hash: a.hash,
      es_nueva: !opciones.completa,
    }));
    const { data, error } = await db
      .from("actuaciones")
      .upsert(filas, { onConflict: "proceso_id,hash", ignoreDuplicates: true })
      .select("id");
    if (error) throw new Error(`No se pudieron guardar las actuaciones: ${error.message}`);
    insertadas = data ?? [];
  }
  const nuevas = opciones.completa ? 0 : insertadas.length;

  const d = r.datos;
  await Promise.all([
    db
      .from("procesos")
      .update({
        id_proceso_fuente: d.idProcesoFuente,
        despacho: d.despacho,
        departamento: d.departamento,
        ponente: d.ponente ?? undefined,
        tipo: d.tipo ?? undefined,
        clase: d.clase ?? undefined,
        subclase: d.subclase ?? undefined,
        partes: d.partes,
        es_privado: d.esPrivado,
        fecha_ultima_actuacion: d.fechaUltimaActuacion,
        estado_consulta: "ok",
        error_consulta: null,
        intentos_fallidos: 0,
        ultima_consulta: ahora,
        robot_reservado_hasta: null,
        ...(opciones.completa ? { historial_incompleto: Boolean(r.historialIncompleto) } : {}),
        // "Último cambio" = cuando Walaw detectó algo nuevo (la carga inicial no cuenta)
        ...(nuevas > 0 ? { ultimo_cambio: ahora } : {}),
      })
      .eq("id", proceso.id),
    registrar("ok", nuevas),
  ]);

  if (nuevas > 0) await crearAvisos(db, proceso, insertadas.map((a) => a.id));

  return { procesoId: proceso.id, estado: "ok", nuevas };
}

/** Avisa al responsable del proceso; si no tiene, a todos los administradores del bufete. */
async function crearAvisos(
  db: SupabaseClient,
  proceso: Pick<Proceso, "id" | "organizacion_id" | "responsable_id">,
  actuacionIds: string[]
) {
  let destinatarios: string[] = [];
  if (proceso.responsable_id) {
    destinatarios = [proceso.responsable_id];
  } else {
    const { data } = await db
      .from("usuarios")
      .select("id")
      .eq("organizacion_id", proceso.organizacion_id)
      .eq("rol", "admin");
    destinatarios = (data ?? []).map((u) => u.id as string);
  }
  if (destinatarios.length === 0) return;

  const filas = destinatarios.flatMap((usuario_id) =>
    actuacionIds.map((actuacion_id) => ({
      organizacion_id: proceso.organizacion_id,
      usuario_id,
      proceso_id: proceso.id,
      actuacion_id,
    }))
  );
  await db.from("notificaciones").upsert(filas, { onConflict: "usuario_id,actuacion_id", ignoreDuplicates: true });
}
