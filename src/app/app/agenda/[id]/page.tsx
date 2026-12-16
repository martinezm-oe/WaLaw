import { Trash2 } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { BotonConfirmar } from "@/app/app/procesos/[id]/cliente";
import { opcionesAgenda } from "@/components/app/lista-agenda";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { Evento } from "@/lib/db/tipos";
import { obtenerSesion } from "@/lib/sesion";
import { createClient } from "@/lib/supabase/server";

import { eliminarEvento } from "../acciones";
import { FormularioEvento } from "../formulario";

export const metadata: Metadata = { title: "Compromiso" };

export default async function EventoPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ volver?: string }> }) {
  const [{ id }, { volver: v }] = await Promise.all([params, searchParams]);
  await obtenerSesion();
  const volver = v?.startsWith("/app/") ? v : "/app/agenda";
  const supabase = await createClient();
  const [{ data }, opciones] = await Promise.all([supabase.from("eventos").select("*").eq("id", id).maybeSingle(), opcionesAgenda()]);
  if (!data) notFound();
  const e = data as Evento;
  return (
    <div className="max-w-3xl">
      <Link href={volver} className="mb-2 inline-block text-sm text-muted-foreground hover:underline">
        ← Volver
      </Link>
      <Card>
        <CardHeader>
          <CardTitle>Editar compromiso</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-6">
          <FormularioEvento evento={e} {...opciones} volver={volver} />
          <div className="flex flex-wrap gap-2 border-t pt-4">
            <a href={`/app/agenda/calendario?id=${e.id}`} download className="inline-flex h-9 items-center rounded-md border px-3 text-sm font-medium hover:bg-accent">
              Agregar a mi calendario (.ics)
            </a>
            <form action={eliminarEvento}>
              <input type="hidden" name="id" value={e.id} />
              <input type="hidden" name="volver" value={volver} />
              <BotonConfirmar variant="ghost" className="text-red-700 hover:text-red-800" mensaje={`¿Quitar «${e.titulo}» de la agenda?`}>
                <Trash2 aria-hidden /> Quitar de la agenda
              </BotonConfirmar>
            </form>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
