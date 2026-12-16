import type { NextRequest } from "next/server";

import { SELECT_EVENTO, type EventoConDatos } from "@/components/app/lista-agenda";
import { etiquetaTipo, inicioDesdeFormulario, partesBogota } from "@/lib/agenda";
import { crearCalendario } from "@/lib/calendario";
import { radicadoLegible, titulo } from "@/lib/formato";
import { obtenerSesion } from "@/lib/sesion";
import { fechaBogota } from "@/lib/suscripcion";
import { createClient } from "@/lib/supabase/server";
import { urlBase } from "@/lib/url";

/**
 * Descarga la agenda como archivo de calendario (.ics) para Google Calendar, Outlook o iPhone.
 * ?id=<evento> → solo ese compromiso. Sin parámetro → todos los próximos. RLS: solo los del bufete.
 */
export async function GET(request: NextRequest) {
  await obtenerSesion();
  const supabase = await createClient();
  const id = request.nextUrl.searchParams.get("id");
  let q = supabase.from("eventos").select(SELECT_EVENTO).order("inicio").limit(500);
  q = id && /^[0-9a-f-]{36}$/.test(id) ? q.eq("id", id) : q.gte("inicio", inicioDesdeFormulario(fechaBogota(), null)!);
  const { data } = await q;
  const base = await urlBase();
  const ics = crearCalendario(
    ((data ?? []) as unknown as EventoConDatos[]).map((e) => {
      const proceso = e.proceso ? e.proceso.alias || titulo(e.proceso.despacho) || radicadoLegible(e.proceso.radicado) : null;
      const url = e.proceso ? `${base}/app/procesos/${e.proceso.id}` : `${base}/app/agenda`;
      return {
        uid: `evento-${e.id}`,
        fin: partesBogota(e.inicio).fecha,
        ...(e.todo_el_dia ? {} : { inicio: e.inicio, duracionMin: e.duracion_min }),
        titulo: `${etiquetaTipo(e.tipo)}: ${e.titulo}${proceso ? ` — ${proceso}` : ""}`,
        lugar: e.lugar,
        descripcion: [
          proceso && `Proceso: ${proceso}`,
          e.proceso && `Radicado: ${radicadoLegible(e.proceso.radicado)}`,
          e.cliente && `Cliente: ${e.cliente.nombre}`,
          e.responsable && `Responsable: ${e.responsable.nombre}`,
          e.notas,
          url,
        ]
          .filter(Boolean)
          .join("\n"),
        url,
      };
    }),
    new Date(),
    "Walaw · Agenda"
  );
  return new Response(ics, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="${id ? "walaw-compromiso.ics" : "walaw-agenda.ics"}"`,
      "Cache-Control": "no-store",
    },
  });
}
