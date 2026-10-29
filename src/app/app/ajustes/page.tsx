import { LogOut } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { salir } from "@/app/(auth)/acciones";
import { Encabezado } from "@/components/app/encabezado";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { esDueno } from "@/lib/dueno";
import { fechaCorta } from "@/lib/formato";
import { pushConfigurado } from "@/lib/push";
import { diasDePrueba, obtenerSesion } from "@/lib/sesion";

import { EliminarBufete, FormularioBufete, FormularioPerfil } from "./formularios";
import { NotificacionesCelular } from "./notificaciones-celular";

export const metadata: Metadata = { title: "Ajustes" };

const NOMBRE_PLAN = { prueba: "Prueba gratuita", basico: "Básico", profesional: "Profesional", firma: "Firma" };

export default async function AjustesPage() {
  const { perfil, organizacion, email } = await obtenerSesion();
  return (
    <>
      <Encabezado titulo="Ajustes" />
      <div className="grid max-w-2xl gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Tu cuenta</CardTitle>
            <CardDescription>{email}</CardDescription>
          </CardHeader>
          <CardContent>
            <FormularioPerfil nombre={perfil.nombre} recibirCorreos={perfil.recibir_correos} />
          </CardContent>
        </Card>

        {pushConfigurado() && (
          <Card>
            <CardHeader>
              <CardTitle>Notificaciones en este aparato</CardTitle>
              <CardDescription>Celular o computador: cada aparato se activa aparte.</CardDescription>
            </CardHeader>
            <CardContent>
              <NotificacionesCelular llavePublica={process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!} />
            </CardContent>
          </Card>
        )}

        {perfil.rol === "admin" && (
          <Card>
            <CardHeader>
              <CardTitle>Bufete</CardTitle>
              <CardDescription>
                Plan: {NOMBRE_PLAN[organizacion.plan]}
                {organizacion.estado_suscripcion === "prueba" &&
                  ` · ${diasDePrueba(organizacion)} días de prueba restantes`}
                {organizacion.estado_suscripcion === "activa" &&
                  (organizacion.suscripcion_hasta ? ` · activo hasta el ${fechaCorta(organizacion.suscripcion_hasta)}` : " · activo")}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <FormularioBufete nombre={organizacion.nombre} />
            </CardContent>
          </Card>
        )}

        {perfil.rol === "admin" && (
          <Card className="border-red-200 dark:border-red-900">
            <CardHeader>
              <CardTitle>Eliminar el bufete</CardTitle>
              <CardDescription>Borra la cuenta del bufete y todos sus datos.</CardDescription>
            </CardHeader>
            <CardContent>
              <EliminarBufete nombre={organizacion.nombre} />
            </CardContent>
          </Card>
        )}

        <Button variant="outline" asChild className="md:hidden">
          <Link href="/app/reportes">Reportes en Excel</Link>
        </Button>
        <Button variant="outline" asChild className="md:hidden">
          <Link href="/app/ayuda">Ayuda</Link>
        </Button>
        {esDueno(email) && (
          <Button variant="outline" asChild className="md:hidden">
            <Link href="/app/dueno">Panel del dueño</Link>
          </Button>
        )}
        <form action={salir} className="md:hidden">
          <Button variant="outline" className="w-full">
            <LogOut aria-hidden /> Salir
          </Button>
        </form>
      </div>
    </>
  );
}
