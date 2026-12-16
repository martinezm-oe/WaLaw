import { CalendarPlus, Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { Encabezado } from "@/components/app/encabezado";
import { ListaAgenda, opcionesAgenda, SELECT_EVENTO, type EventoConDatos } from "@/components/app/lista-agenda";
import { TerminosEnCurso } from "@/components/app/terminos-en-curso";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { inicioDesdeFormulario } from "@/lib/agenda";
import { obtenerSesion } from "@/lib/sesion";
import { fechaBogota } from "@/lib/suscripcion";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

import { FormularioEvento } from "./formulario";

export const metadata: Metadata = { title: "Agenda" };

type Filtros = { nuevo?: string; proceso?: string; cliente?: string; mios?: string; pasados?: string };

export default async function AgendaPage({ searchParams }: { searchParams: Promise<Filtros> }) {
  const f = await searchParams;
  const { perfil } = await obtenerSesion();
  const supabase = await createClient();
  const desdeHoy = inicioDesdeFormulario(fechaBogota(), null)!;
  let q = supabase.from("eventos").select(SELECT_EVENTO);
  q = f.pasados ? q.lt("inicio", desdeHoy).order("inicio", { ascending: false }) : q.gte("inicio", desdeHoy).order("inicio");
  if (f.mios) q = q.eq("responsable_id", perfil.id);
  const [{ data }, opciones] = await Promise.all([q.limit(300), f.nuevo ? opcionesAgenda() : null]);
  const eventos = (data ?? []) as unknown as EventoConDatos[];

  const filtro = (activo: boolean, href: string, texto: string) => (
    <Link
      href={href}
      className={cn("rounded-full border px-3 py-1 text-sm", activo ? "border-primary bg-primary text-primary-foreground" : "hover:bg-accent")}
      aria-current={activo ? "page" : undefined}
    >
      {texto}
    </Link>
  );
  const con = (extra: Partial<Filtros>) => {
    const p = new URLSearchParams(Object.entries({ mios: f.mios, pasados: f.pasados, ...extra }).filter(([, v]) => v) as [string, string][]);
    return `/app/agenda${p.size ? `?${p}` : ""}`;
  };

  return (
    <>
      <Encabezado titulo="Agenda" descripcion="Audiencias, citas y vencimientos del bufete. Lo que agendas aquí lo ve todo tu equipo.">
        <Button variant="outline" asChild>
          <a href="/app/agenda/calendario" download>
            <CalendarPlus aria-hidden /> Llevar a mi calendario
          </a>
        </Button>
        <Button asChild>
          <Link href="/app/agenda?nuevo=1">
            <Plus aria-hidden /> Agendar
          </Link>
        </Button>
      </Encabezado>

      {f.nuevo && opciones && (
        <Card className="mb-6 max-w-3xl">
          <CardHeader>
            <CardTitle>Nuevo compromiso</CardTitle>
          </CardHeader>
          <CardContent>
            <FormularioEvento
              {...opciones}
              inicial={{ proceso: f.proceso, cliente: f.cliente, responsable: perfil.id }}
              volver={f.proceso ? `/app/procesos/${f.proceso}` : f.cliente ? `/app/clientes/${f.cliente}` : "/app/agenda"}
            />
          </CardContent>
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_340px] [&>*]:min-w-0">
        <div>
          <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="Filtros">
            {filtro(!f.mios, con({ mios: undefined }), "Todo el bufete")}
            {filtro(Boolean(f.mios), con({ mios: "1" }), "Solo los míos")}
            {filtro(Boolean(f.pasados), con({ pasados: f.pasados ? undefined : "1" }), f.pasados ? "Ver próximos" : "Ver pasados")}
          </div>
          {eventos.length === 0 ? (
            <div className="rounded-lg border border-dashed p-10 text-center text-sm text-muted-foreground">
              {f.pasados ? "No hay compromisos pasados." : "No hay compromisos próximos. Toca «Agendar» para registrar una audiencia o una cita."}
            </div>
          ) : (
            <ListaAgenda eventos={eventos} volver={con({})} />
          )}
        </div>
        <aside>
          <TerminosEnCurso limite={6} />
        </aside>
      </div>
    </>
  );
}
