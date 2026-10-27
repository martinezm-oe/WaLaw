import type { NextRequest } from "next/server";

import { exportarActuaciones } from "@/lib/excel";
import { obtenerSesion } from "@/lib/sesion";
import { todasLasFilas } from "@/lib/supabase/paginar";
import { createClient } from "@/lib/supabase/server";

import { descargaExcel } from "../descarga";

const FECHA = /^\d{4}-\d{2}-\d{2}$/;

export async function GET(request: NextRequest) {
  await obtenerSesion();
  const hoy = new Date().toLocaleDateString("en-CA", { timeZone: "America/Bogota" });
  const hace30 = new Date(Date.now() - 30 * 86_400_000).toLocaleDateString("en-CA", { timeZone: "America/Bogota" });
  let desde = request.nextUrl.searchParams.get("desde") ?? hace30;
  let hasta = request.nextUrl.searchParams.get("hasta") ?? hoy;
  if (!FECHA.test(desde)) desde = hace30;
  if (!FECHA.test(hasta)) hasta = hoy;
  if (desde > hasta) [desde, hasta] = [hasta, desde];
  const soloMios = request.nextUrl.searchParams.get("mios") === "1";

  const supabase = await createClient();
  const { perfil } = await obtenerSesion();
  const { data } = await todasLasFilas((inicio, fin) => {
    let q = supabase
      .from("actuaciones")
      .select(
        "fecha, actuacion, anotacion, fecha_inicio_termino, fecha_fin_termino, creada_en, proceso:procesos!inner(radicado, alias, despacho, responsable_id, responsable:usuarios(nombre))"
      )
      .gte("fecha", desde)
      .lte("fecha", hasta)
      .order("fecha", { ascending: false })
      .order("id");
    if (soloMios) q = q.eq("proceso.responsable_id", perfil.id);
    return q.range(inicio, fin);
  });

  type P = { radicado: string; alias: string | null; despacho: string | null; responsable: { nombre: string } | null };
  const filas = (data ?? []).map((a) => {
    const p = a.proceso as unknown as P;
    return {
      fecha: a.fecha,
      radicado: p.radicado,
      alias: p.alias,
      despacho: p.despacho,
      responsable: p.responsable?.nombre ?? null,
      actuacion: a.actuacion,
      anotacion: a.anotacion,
      fecha_inicio_termino: a.fecha_inicio_termino,
      fecha_fin_termino: a.fecha_fin_termino,
      detectada: a.creada_en,
    };
  });
  return descargaExcel(await exportarActuaciones(filas, desde, hasta), `actuaciones-${desde}-a-${hasta}`);
}
