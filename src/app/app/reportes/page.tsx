import { FileSpreadsheet, FolderOpen, ScrollText, Users } from "lucide-react";
import type { Metadata } from "next";

import { Encabezado } from "@/components/app/encabezado";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { obtenerSesion } from "@/lib/sesion";

export const metadata: Metadata = { title: "Reportes" };

export default async function ReportesPage() {
  await obtenerSesion();
  const hoy = new Date().toLocaleDateString("en-CA", { timeZone: "America/Bogota" });
  const hace30 = new Date(Date.now() - 30 * 86_400_000).toLocaleDateString("en-CA", { timeZone: "America/Bogota" });

  return (
    <>
      <Encabezado titulo="Reportes" descripcion="Descarga la información de tu bufete en Excel." />
      <div className="grid max-w-4xl gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <FolderOpen className="size-5 text-primary" aria-hidden />
            <CardTitle className="mt-2">Todos los procesos</CardTitle>
            <CardDescription>Radicado, despacho, partes, responsable, estado y fechas.</CardDescription>
          </CardHeader>
          <CardContent>
            <form action="/app/reportes/procesos" method="get" className="grid gap-3">
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="archivados" value="1" className="size-4 accent-primary" />
                Incluir archivados
              </label>
              <Button type="submit" variant="outline" className="justify-self-start">
                <FileSpreadsheet aria-hidden /> Descargar Excel
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <Users className="size-5 text-primary" aria-hidden />
            <CardTitle className="mt-2">Informe de registro</CardTitle>
            <CardDescription>Qué procesos tiene a cargo cada abogado (resumen y detalle).</CardDescription>
          </CardHeader>
          <CardContent>
            <Button variant="outline" asChild>
              <a href="/app/reportes/registro" download>
                <FileSpreadsheet aria-hidden /> Descargar Excel
              </a>
            </Button>
          </CardContent>
        </Card>

        <Card className="md:col-span-2">
          <CardHeader>
            <ScrollText className="size-5 text-primary" aria-hidden />
            <CardTitle className="mt-2">Actuaciones por rango de fechas</CardTitle>
            <CardDescription>Todo lo que registraron los juzgados en tus procesos entre dos fechas.</CardDescription>
          </CardHeader>
          <CardContent>
            <form action="/app/reportes/actuaciones" method="get" className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
              <div className="grid gap-2">
                <Label htmlFor="desde">Desde</Label>
                <Input id="desde" name="desde" type="date" defaultValue={hace30} max={hoy} required />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="hasta">Hasta</Label>
                <Input id="hasta" name="hasta" type="date" defaultValue={hoy} max={hoy} required />
              </div>
              <Button type="submit" variant="outline">
                <FileSpreadsheet aria-hidden /> Descargar Excel
              </Button>
              <label className="flex items-center gap-2 text-sm sm:col-span-3">
                <input type="checkbox" name="mios" value="1" className="size-4 accent-primary" />
                Solo los procesos a mi cargo
              </label>
            </form>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
