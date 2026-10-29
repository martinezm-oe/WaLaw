import type { Metadata } from "next";
import { ClipboardPaste, ListChecks } from "lucide-react";
import Link from "next/link";

import { Encabezado } from "@/components/app/encabezado";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { obtenerSesion } from "@/lib/sesion";
import { createClient } from "@/lib/supabase/server";

import { FormularioExcel, FormularioProceso } from "./formularios";

// La acción de registrar / "Consultar ahora" consulta la Rama Judicial: puede tardar (tope interno de 42 s)
export const maxDuration = 60;
export const metadata: Metadata = { title: "Registrar proceso" };

export default async function NuevoProcesoPage() {
  const { perfil } = await obtenerSesion();
  const supabase = await createClient();
  const { data: usuarios } = await supabase.from("usuarios").select("id, nombre").order("nombre");

  return (
    <>
      <Link href="/app/procesos" className="mb-2 inline-block text-sm text-muted-foreground hover:underline">
        ← Procesos
      </Link>
      <Encabezado titulo="Registrar procesos" />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Pegar radicados</CardTitle>
            <CardDescription>
              ¿Tienes una lista? Copia los radicados de Excel, Word o un correo y pégalos todos de una vez. Walaw quita los
              repetidos, los busca en la Rama Judicial y te entrega un informe.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-2 sm:flex-row">
            <Button asChild>
              <Link href="/app/procesos/pegar">
                <ClipboardPaste aria-hidden /> Pegar radicados
              </Link>
            </Button>
            <Button variant="outline" asChild>
              <Link href="/app/procesos/verificar">
                <ListChecks aria-hidden /> ¿Cuáles me faltan?
              </Link>
            </Button>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Un proceso</CardTitle>
            <CardDescription>Walaw lo consulta de inmediato en la Rama Judicial.</CardDescription>
          </CardHeader>
          <CardContent>
            <FormularioProceso usuarios={usuarios ?? []} yo={perfil.id} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Carga masiva</CardTitle>
            <CardDescription>Sube muchos procesos a la vez con un Excel.</CardDescription>
          </CardHeader>
          <CardContent>
            <FormularioExcel />
          </CardContent>
        </Card>
      </div>
    </>
  );
}
