"use server";

import { revalidatePath } from "next/cache";

import { cupoProcesos, mensajeLimite } from "@/lib/cupos";
import type { EstadoConsulta, Fuente } from "@/lib/db/tipos";
import { leerRadicadosPegados, MAX_RADICADOS_PEGADOS } from "@/lib/pegar-radicados";
import { obtenerSesion, organizacionActiva } from "@/lib/sesion";
import { createClient } from "@/lib/supabase/server";

import type { Omitido } from "./tipos";

const SAMAI_NO_DISPONIBLE =
  "La consulta automática en SAMAI todavía no está disponible. Si el proceso es de un juzgado o tribunal de la Rama Judicial (civil, laboral, familia, penal…), regístralo con la fuente Rama Judicial (CPNU).";
const SIN_SUSCRIPCION =
  "Tu periodo de prueba terminó: Walaw no está vigilando procesos de tu bufete. Elige un plan en /planes para seguir.";

export type Revision = {
  error?: string;
  /** Radicados que se pueden registrar (no estaban en el bufete) */
  nuevos: string[];
  omitidos: Omitido[];
  /** Cuántos de los nuevos caben en el plan */
  disponibles: number;
  limite?: string;
};

type Supa = Awaited<ReturnType<typeof createClient>>;

async function clasificar(supabase: Supa, texto: string, fuente: Fuente) {
  const lectura = leerRadicadosPegados(String(texto ?? "").slice(0, 200_000));
  const omitidos: Omitido[] = [
    ...lectura.invalidos.map((i) => ({ radicado: i.valor, motivo: "invalido" as const, detalle: i.motivo })),
    ...lectura.repetidos.map((r) => ({ radicado: r, motivo: "repetido" as const })),
  ];
  // Solo se consulta por los radicados pegados (no se trae todo el bufete). RLS: solo los del bufete.
  const ya = new Set<string>();
  for (let i = 0; i < lectura.validos.length; i += 200) {
    const { data } = await supabase
      .from("procesos")
      .select("radicado")
      .eq("fuente", fuente)
      .in("radicado", lectura.validos.slice(i, i + 200));
    for (const p of data ?? []) ya.add(p.radicado as string);
  }
  const nuevos: string[] = [];
  for (const r of lectura.validos) {
    if (ya.has(r)) omitidos.push({ radicado: r, motivo: "registrado" });
    else nuevos.push(r);
  }
  if (lectura.excedentes > 0) {
    omitidos.push({
      radicado: `${lectura.excedentes} más`,
      motivo: "excedente",
      detalle: `Se pueden pegar hasta ${MAX_RADICADOS_PEGADOS} radicados a la vez. Pega el resto en otra tanda.`,
    });
  }
  return { nuevos, omitidos };
}

function leerFuente(v: unknown): Fuente {
  return v === "samai" ? "samai" : "cpnu";
}

/** Paso 1: revisa lo pegado sin registrar nada todavía. */
export async function revisarPegado(texto: string, fuenteTxt: string): Promise<Revision> {
  const { organizacion } = await obtenerSesion();
  if (!organizacionActiva(organizacion)) return { error: SIN_SUSCRIPCION, nuevos: [], omitidos: [], disponibles: 0 };
  if (fuenteTxt === "samai") return { error: SAMAI_NO_DISPONIBLE, nuevos: [], omitidos: [], disponibles: 0 };
  const supabase = await createClient();
  const { nuevos, omitidos } = await clasificar(supabase, texto, leerFuente(fuenteTxt));
  const { disponibles } = await cupoProcesos(supabase, organizacion);
  const limite = nuevos.length > disponibles ? mensajeLimite(organizacion, "procesos") : undefined;
  return { nuevos, omitidos, disponibles, limite };
}

export type Registro = {
  error?: string;
  registrados: { id: string; radicado: string }[];
  omitidos: Omitido[];
};

/**
 * Paso 2: registra los nuevos (quedan "pendientes" de su primera consulta).
 * Se vuelve a validar todo en el servidor: no se confía en lo que diga la pantalla.
 */
export async function registrarPegados(texto: string, fuenteTxt: string, responsableTxt: string): Promise<Registro> {
  const { organizacion } = await obtenerSesion();
  if (!organizacionActiva(organizacion)) return { error: SIN_SUSCRIPCION, registrados: [], omitidos: [] };
  if (fuenteTxt === "samai") return { error: SAMAI_NO_DISPONIBLE, registrados: [], omitidos: [] };
  const fuente = leerFuente(fuenteTxt);
  const supabase = await createClient();

  // El responsable debe ser del equipo (RLS: solo se ven los usuarios del bufete)
  let responsable_id: string | null = null;
  if (/^[0-9a-f-]{36}$/.test(responsableTxt)) {
    const { data } = await supabase.from("usuarios").select("id").eq("id", responsableTxt).maybeSingle();
    responsable_id = (data?.id as string | undefined) ?? null;
  }

  const { nuevos, omitidos } = await clasificar(supabase, texto, fuente);
  const { disponibles } = await cupoProcesos(supabase, organizacion);
  if (nuevos.length > disponibles) {
    for (const r of nuevos.splice(disponibles)) omitidos.push({ radicado: r, motivo: "sin_cupo" });
  }
  if (nuevos.length === 0) {
    const error = omitidos.some((o) => o.motivo === "sin_cupo")
      ? mensajeLimite(organizacion, "procesos")
      : "No hay radicados nuevos para registrar.";
    return { error, registrados: [], omitidos };
  }

  const registrados: Registro["registrados"] = [];
  for (let i = 0; i < nuevos.length; i += 200) {
    const lote = nuevos.slice(i, i + 200).map((radicado) => ({ radicado, fuente, responsable_id }));
    const { data, error } = await supabase.from("procesos").insert(lote).select("id, radicado");
    if (error) {
      // Si otra persona registró uno de estos al mismo tiempo, el lote entero falla: se intenta uno por uno
      for (const fila of lote) {
        const uno = await supabase.from("procesos").insert(fila).select("id, radicado").single();
        if (uno.data) registrados.push(uno.data as { id: string; radicado: string });
        else omitidos.push({ radicado: fila.radicado, motivo: uno.error?.code === "23505" ? "registrado" : "fallo" });
      }
      continue;
    }
    registrados.push(...((data ?? []) as { id: string; radicado: string }[]));
  }

  revalidatePath("/app/procesos");
  return { registrados, omitidos };
}

export type FilaInforme = {
  id: string;
  radicado: string;
  estado: EstadoConsulta;
  despacho: string | null;
  partes: string | null;
  error: string | null;
};

/** Paso 3: estado final de los procesos registrados en esta carga (para el informe). */
export async function estadoDeLaCarga(ids: string[]): Promise<FilaInforme[]> {
  await obtenerSesion();
  const validos = ids.filter((x) => /^[0-9a-f-]{36}$/.test(x)).slice(0, MAX_RADICADOS_PEGADOS);
  const supabase = await createClient();
  const filas: FilaInforme[] = [];
  for (let i = 0; i < validos.length; i += 200) {
    const { data } = await supabase
      .from("procesos")
      .select("id, radicado, estado_consulta, despacho, partes, error_consulta")
      .in("id", validos.slice(i, i + 200));
    for (const p of data ?? []) {
      filas.push({
        id: p.id as string,
        radicado: p.radicado as string,
        estado: p.estado_consulta as EstadoConsulta,
        despacho: (p.despacho as string | null) ?? null,
        partes: (p.partes as string | null) ?? null,
        error: (p.error_consulta as string | null) ?? null,
      });
    }
  }
  const orden = new Map(validos.map((id, i) => [id, i]));
  return filas.sort((a, b) => (orden.get(a.id) ?? 0) - (orden.get(b.id) ?? 0));
}

export type FilaVerificacion = {
  radicado: string;
  estado: "vigilado" | "archivado" | "no_registrado";
  /** Proceso del bufete (si está registrado) */
  id?: string;
  alias?: string | null;
  despacho?: string | null;
};

export type Verificacion = {
  error?: string;
  filas: FilaVerificacion[];
  invalidos: { valor: string; motivo: string }[];
  repetidos: number;
  excedentes: number;
};

/** "¿Cuáles me faltan?": dice cuáles de los radicados pegados ya vigila el bufete y cuáles no. No registra nada. */
export async function verificarRadicados(texto: string): Promise<Verificacion> {
  await obtenerSesion();
  const lectura = leerRadicadosPegados(String(texto ?? "").slice(0, 200_000));
  const supabase = await createClient();
  const registrados = new Map<string, { id: string; alias: string | null; despacho: string | null; archivado: boolean }>();
  for (let i = 0; i < lectura.validos.length; i += 200) {
    const { data, error } = await supabase
      .from("procesos")
      .select("id, radicado, alias, despacho, archivado")
      .in("radicado", lectura.validos.slice(i, i + 200));
    if (error) return { error: "No se pudo verificar. Intenta de nuevo.", filas: [], invalidos: [], repetidos: 0, excedentes: 0 };
    for (const p of data ?? []) {
      const previo = registrados.get(p.radicado as string);
      // Si está en las dos fuentes, cuenta como vigilado si alguna está activa
      if (previo && !previo.archivado) continue;
      registrados.set(p.radicado as string, {
        id: p.id as string,
        alias: (p.alias as string | null) ?? null,
        despacho: (p.despacho as string | null) ?? null,
        archivado: Boolean(p.archivado),
      });
    }
  }
  const filas: FilaVerificacion[] = lectura.validos.map((radicado) => {
    const p = registrados.get(radicado);
    if (!p) return { radicado, estado: "no_registrado" };
    return { radicado, estado: p.archivado ? "archivado" : "vigilado", id: p.id, alias: p.alias, despacho: p.despacho };
  });
  return { filas, invalidos: lectura.invalidos, repetidos: lectura.repetidos.length, excedentes: lectura.excedentes };
}
