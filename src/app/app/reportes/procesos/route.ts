import type { NextRequest } from "next/server";

import { exportarProcesos } from "@/lib/excel";
import { obtenerSesion } from "@/lib/sesion";
import { todasLasFilas } from "@/lib/supabase/paginar";
import { createClient } from "@/lib/supabase/server";

import { descargaExcel } from "../descarga";

export async function GET(request: NextRequest) {
  await obtenerSesion();
  const incluirArchivados = request.nextUrl.searchParams.get("archivados") === "1";
  const supabase = await createClient();
  const { data } = await todasLasFilas((desde, hasta) => {
    let q = supabase
      .from("procesos")
      .select("radicado, alias, fuente, despacho, partes, clase, estado_consulta, fecha_ultima_actuacion, ultima_consulta, archivado, responsable:usuarios(nombre)")
      .order("fecha_ultima_actuacion", { ascending: false, nullsFirst: false })
      .order("id");
    if (!incluirArchivados) q = q.eq("archivado", false);
    return q.range(desde, hasta);
  });
  const filas = (data ?? []).map((p) => ({
    ...p,
    estado: p.estado_consulta,
    responsable: (p.responsable as unknown as { nombre: string } | null)?.nombre ?? null,
  }));
  return descargaExcel(await exportarProcesos(filas), "procesos");
}
