import type { NextRequest } from "next/server";

import { crearCalendario } from "@/lib/calendario";
import { radicadoLegible, titulo } from "@/lib/formato";
import { obtenerSesion } from "@/lib/sesion";
import { fechaBogota } from "@/lib/suscripcion";
import { createClient } from "@/lib/supabase/server";
import { urlBase } from "@/lib/url";

type Fila = {
  id: string;
  actuacion: string;
  anotacion: string | null;
  fecha_inicio_termino: string;
  fecha_fin_termino: string;
  proceso: { id: string; alias: string | null; radicado: string; despacho: string | null };
};

/**
 * Descarga los términos en curso como archivo de calendario (.ics) para Google Calendar, Outlook o iPhone.
 * ?actuacion=<id> → solo ese término. Sin parámetro → todos los que aún no vencen.
 * Con la sesión del usuario: RLS garantiza que solo salgan los de su bufete.
 */
export async function GET(request: NextRequest) {
  await obtenerSesion();
  const supabase = await createClient();
  const actuacion = request.nextUrl.searchParams.get("actuacion");
  let q = supabase
    .from("actuaciones")
    .select(
      "id, actuacion, anotacion, fecha_inicio_termino, fecha_fin_termino, proceso:procesos!inner(id, alias, radicado, despacho, archivado)"
    )
    .not("fecha_inicio_termino", "is", null)
    .not("fecha_fin_termino", "is", null)
    .order("fecha_fin_termino")
    .limit(500);
  q = actuacion && /^[0-9a-f-]{36}$/.test(actuacion) ? q.eq("id", actuacion) : q.gte("fecha_fin_termino", fechaBogota()).eq("proceso.archivado", false);
  const { data } = await q;
  const filas = ((data ?? []) as unknown as Fila[]).filter((a) => actuacion || a.fecha_inicio_termino !== a.fecha_fin_termino);

  const base = await urlBase();
  const ics = crearCalendario(
    filas.map((a) => {
      const nombre = a.proceso.alias || titulo(a.proceso.despacho) || radicadoLegible(a.proceso.radicado);
      return {
        uid: a.id,
        fin: a.fecha_fin_termino,
        titulo: `Vence término: ${a.actuacion} — ${nombre}`,
        descripcion: [
          `Proceso: ${nombre}`,
          `Radicado: ${radicadoLegible(a.proceso.radicado)}`,
          a.proceso.despacho ? `Despacho: ${titulo(a.proceso.despacho)}` : "",
          `Término publicado por el despacho: del ${a.fecha_inicio_termino} al ${a.fecha_fin_termino}.`,
          a.anotacion ? `Anotación: ${a.anotacion}` : "",
          "Fechas tal como las publicó el despacho en la Consulta de Procesos. Verifícalas en el expediente.",
          `${base}/app/procesos/${a.proceso.id}`,
        ]
          .filter(Boolean)
          .join("\n"),
        url: `${base}/app/procesos/${a.proceso.id}`,
      };
    })
  );
  const nombreArchivo = actuacion ? "walaw-termino.ics" : "walaw-terminos.ics";
  return new Response(ics, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="${nombreArchivo}"`,
      "Cache-Control": "no-store",
    },
  });
}
