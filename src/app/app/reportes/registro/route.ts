import { exportarRegistro, type FilaRegistro } from "@/lib/excel";
import { obtenerSesion } from "@/lib/sesion";
import { todasLasFilas } from "@/lib/supabase/paginar";
import { createClient } from "@/lib/supabase/server";

import { descargaExcel } from "../descarga";

export async function GET() {
  await obtenerSesion();
  const supabase = await createClient();
  const [{ data: usuarios }, { data: procesos }] = await Promise.all([
    supabase.from("usuarios").select("id, nombre, email, rol").order("nombre"),
    todasLasFilas((desde, hasta) =>
      supabase
        .from("procesos")
        .select("radicado, alias, despacho, fecha_ultima_actuacion, estado_consulta, responsable_id")
        .eq("archivado", false)
        .order("radicado")
        .order("id")
        .range(desde, hasta)
    ),
  ]);
  const aFila = (p: NonNullable<typeof procesos>[number]) => ({
    radicado: p.radicado,
    alias: p.alias,
    despacho: p.despacho,
    fecha_ultima_actuacion: p.fecha_ultima_actuacion,
    estado: p.estado_consulta,
  });
  const abogados: FilaRegistro[] = (usuarios ?? []).map((u) => ({
    abogado: u.nombre,
    email: u.email,
    rol: u.rol,
    procesos: (procesos ?? []).filter((p) => p.responsable_id === u.id).map(aFila),
  }));
  const sinResponsable = (procesos ?? []).filter((p) => !p.responsable_id).map(aFila);
  return descargaExcel(await exportarRegistro(abogados, sinResponsable), "informe-de-registro");
}
