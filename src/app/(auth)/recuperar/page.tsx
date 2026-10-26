import type { Metadata } from "next";
import Link from "next/link";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

import { recuperarClave } from "../acciones";
import { FormularioAuth } from "../formulario";

export const metadata: Metadata = { title: "Recuperar contraseña" };

export default function RecuperarPage() {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-xl">Recuperar contraseña</CardTitle>
        <CardDescription>Te enviaremos un enlace para crear una nueva.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        <FormularioAuth
          accion={recuperarClave}
          campos={[{ nombre: "email", etiqueta: "Correo", tipo: "email", autoComplete: "email" }]}
          boton="Enviar enlace"
          botonCargando="Enviando…"
        />
        <Link href="/ingresar" className="text-center text-sm text-muted-foreground underline-offset-4 hover:underline">
          Volver a ingresar
        </Link>
      </CardContent>
    </Card>
  );
}
