import { CalendarPlus, MapPin } from "lucide-react";
import Link from "next/link";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { agruparPorDia, diaLegible, etiquetaTipo, horaLegible } from "@/lib/agenda";
import type { Evento } from "@/lib/db/tipos";
import { radicadoLegible, titulo } from "@/lib/formato";
import { fechaBogota } from "@/lib/suscripcion";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

export type EventoConDatos = Evento & {
  proceso: { id: string; radicado: string; alias: string | null; despacho: string | null } | null;
  cliente: { id: string; nombre: string } | null;
  responsable: { nombre: string } | null;
};

export const SELECT_EVENTO =
  "*, proceso:procesos(id, radicado, alias, despacho), cliente:clientes(id, nombre), responsable:usuarios!eventos_responsable_id_fkey(nombre)";

/** Opciones para los selectores del formulario (procesos activos, clientes y equipo del bufete). */
export async function opcionesAgenda() {
  const supabase = await createClient();
  const [{ data: procesos }, { data: clientes }, { data: usuarios }] = await Promise.all([
    supabase.from("procesos").select("id, radicado, alias, despacho").eq("archivado", false).order("radicado").limit(1000),
    supabase.from("clientes").select("id, nombre").order("nombre").limit(1000),
    supabase.from("usuarios").select("id, nombre").order("nombre"),
  ]);
  return {
    procesos: (procesos ?? []).map((p) => ({
      id: p.id,
      nombre: `${radicadoLegible(p.radicado)}${p.alias ? ` · ${p.alias}` : p.despacho ? ` · ${titulo(p.despacho)}` : ""}`,
    })),
    clientes: clientes ?? [],
    usuarios: usuarios ?? [],
  };
}

const colorTipo: Record<string, string> = {
  audiencia: "bg-primary/10 text-primary",
  cita: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200",
  vencimiento: "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200",
  otro: "bg-secondary text-secondary-foreground",
};

/** Lista de compromisos agrupada por día. `volver` es la página a la que regresa al editar. */
export function ListaAgenda({ eventos, volver, ocultar = [] }: { eventos: EventoConDatos[]; volver: string; ocultar?: ("proceso" | "cliente")[] }) {
  const hoy = fechaBogota();
  return (
    <div className="grid gap-4">
      {agruparPorDia(eventos).map((g) => (
        <section key={g.fecha} aria-label={diaLegible(g.fecha, hoy)}>
          <h3 className={cn("mb-1.5 text-sm font-semibold", g.fecha === hoy && "text-primary")}>{diaLegible(g.fecha, hoy)}</h3>
          <ul className="divide-y rounded-md border [&>*]:min-w-0">
            {g.eventos.map((e) => (
              <li key={e.id} className="flex gap-3 p-3" data-prueba="evento">
                <div className="w-16 shrink-0 text-xs font-medium tabular-nums text-muted-foreground">{e.todo_el_dia ? "Todo el día" : horaLegible(e.inicio)}</div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-medium", colorTipo[e.tipo])}>{etiquetaTipo(e.tipo)}</span>
                    <Link href={`/app/agenda/${e.id}?volver=${encodeURIComponent(volver)}`} className="font-medium break-words hover:underline">
                      {e.titulo}
                    </Link>
                  </div>
                  {e.lugar && (
                    <p className="mt-1 flex items-start gap-1 text-xs break-words text-muted-foreground">
                      <MapPin className="mt-0.5 size-3 shrink-0" aria-hidden />
                      {/^https?:\/\//.test(e.lugar) ? (
                        <a href={e.lugar} target="_blank" rel="noopener noreferrer" className="break-all underline">
                          {e.lugar}
                        </a>
                      ) : (
                        e.lugar
                      )}
                    </p>
                  )}
                  <p className="mt-1 text-xs break-words text-muted-foreground">
                    {[
                      e.proceso && !ocultar.includes("proceso") && (
                        <Link key="p" href={`/app/procesos/${e.proceso.id}`} className="hover:underline">
                          {e.proceso.alias || radicadoLegible(e.proceso.radicado)}
                        </Link>
                      ),
                      e.cliente && !ocultar.includes("cliente") && (
                        <Link key="c" href={`/app/clientes/${e.cliente.id}`} className="hover:underline">
                          {e.cliente.nombre}
                        </Link>
                      ),
                      e.responsable && <span key="r">{e.responsable.nombre}</span>,
                    ]
                      .filter(Boolean)
                      .flatMap((x, i) => (i ? [<span key={`s${i}`}> · </span>, x] : [x]))}
                  </p>
                </div>
                <a
                  href={`/app/agenda/calendario?id=${e.id}`}
                  download
                  className="shrink-0 self-start text-muted-foreground hover:text-foreground"
                  aria-label={`Agregar «${e.titulo}» a mi calendario`}
                  title="Agregar a mi calendario"
                >
                  <CalendarPlus className="size-4" aria-hidden />
                </a>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

/** Tarjeta de Inicio: compromisos de los próximos 7 días. */
export async function ProximosCompromisos() {
  const supabase = await createClient();
  const hoy = fechaBogota();
  const desde = new Date(Date.parse(`${hoy}T00:00:00-05:00`)).toISOString();
  const hasta = new Date(Date.parse(`${hoy}T00:00:00-05:00`) + 8 * 86_400_000).toISOString();
  const { data } = await supabase.from("eventos").select(SELECT_EVENTO).gte("inicio", desde).lt("inicio", hasta).order("inicio").limit(8);
  const eventos = (data ?? []) as unknown as EventoConDatos[];
  return (
    <Card>
      <CardHeader>
        <CardTitle>Próximos compromisos</CardTitle>
        <CardDescription>Audiencias, citas y vencimientos de esta semana.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-3">
        {eventos.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nada agendado para los próximos 7 días.</p>
        ) : (
          <ListaAgenda eventos={eventos} volver="/app" />
        )}
        <Link href="/app/agenda" className="text-sm font-medium text-primary underline-offset-4 hover:underline">
          Ver la agenda
        </Link>
      </CardContent>
    </Card>
  );
}
