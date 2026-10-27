import type { Metadata } from "next";
import Link from "next/link";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

import { registrar } from "../acciones";
import { FormularioAuth } from "../formulario";

export const metadata: Metadata = { title: "Crear cuenta" };

export default function RegistroPage() {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-xl">Prueba Walaw 15 días gratis</CardTitle>
        <CardDescription>Sin tarjeta de crédito. Crea la cuenta de tu bufete en un minuto.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        <FormularioAuth
          accion={registrar}
          campos={[
            { nombre: "nombre", etiqueta: "Tu nombre", autoComplete: "name" },
            { nombre: "bufete", etiqueta: "Nombre del bufete o firma", autoComplete: "organization" },
            { nombre: "email", etiqueta: "Correo", tipo: "email", autoComplete: "email" },
            {
              nombre: "password",
              etiqueta: "Contraseña",
              tipo: "password",
              autoComplete: "new-password",
              ayuda: "Mínimo 8 caracteres.",
            },
          ]}
          pedirAceptacion
          boton="Crear cuenta"
          botonCargando="Creando cuenta…"
        />
        <p className="text-center text-sm text-muted-foreground">
          ¿Ya tienes cuenta?{" "}
          <Link href="/ingresar" className="font-medium text-primary underline-offset-4 hover:underline">
            Ingresa
          </Link>
        </p>
      </CardContent>
    </Card>
  );
}
