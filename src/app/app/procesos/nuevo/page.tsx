import type { Metadata } from "next";
import Link from "next/link";

import { Encabezado } from "@/components/app/encabezado";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { obtenerSesion } from "@/lib/sesion";
import { createClient } from "@/lib/supabase/server";

import { FormularioExcel, FormularioProceso } from "./formularios";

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
