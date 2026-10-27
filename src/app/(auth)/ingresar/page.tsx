import type { Metadata } from "next";
import Link from "next/link";

import { Alerta } from "@/components/ui/alerta";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

import { ingresar } from "../acciones";
import { FormularioAuth } from "../formulario";

export const metadata: Metadata = { title: "Ingresar" };

export default async function IngresarPage({
  searchParams,
}: {
  searchParams: Promise<{ siguiente?: string; error?: string; eliminado?: string }>;
}) {
  const { siguiente, error, eliminado } = await searchParams;
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-xl">Ingresar</CardTitle>
        <CardDescription>Entra para ver tus procesos.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        {eliminado && <Alerta tipo="exito">La cuenta del bufete y todos sus datos se eliminaron.</Alerta>}
        {error === "enlace" && (
          <Alerta tipo="error">
            Ese enlace ya no sirve (venció o ya se usó). Ingresa con tu contraseña o pide uno nuevo en “¿Olvidaste tu contraseña?”.
          </Alerta>
        )}
        {error === "perfil" && (
          <Alerta tipo="error">No encontramos el perfil de tu cuenta. Escríbenos para ayudarte.</Alerta>
        )}
        <FormularioAuth
          accion={ingresar}
          ocultos={{ siguiente: siguiente ?? "/app" }}
          campos={[
            { nombre: "email", etiqueta: "Correo", tipo: "email", autoComplete: "email" },
            { nombre: "password", etiqueta: "Contraseña", tipo: "password", autoComplete: "current-password" },
          ]}
          boton="Ingresar"
          botonCargando="Ingresando…"
        />
        <div className="flex flex-col gap-2 text-center text-sm">
          <Link href="/recuperar" className="text-muted-foreground underline-offset-4 hover:underline">
            ¿Olvidaste tu contraseña?
          </Link>
          <p className="text-muted-foreground">
            ¿Tu bufete aún no usa Walaw?{" "}
            <Link href="/registro" className="font-medium text-primary underline-offset-4 hover:underline">
              Prueba 15 días gratis
            </Link>
          </p>
        </div>
      </CardContent>
    </Card>
  );
}
