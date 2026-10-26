import type { Metadata } from "next";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

import { actualizarClave } from "../acciones";
import { FormularioAuth } from "../formulario";

export const metadata: Metadata = { title: "Nueva contraseña" };

export default function ActualizarClavePage() {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-xl">Crea tu nueva contraseña</CardTitle>
        <CardDescription>Mínimo 8 caracteres.</CardDescription>
      </CardHeader>
      <CardContent>
        <FormularioAuth
          accion={actualizarClave}
          campos={[
            { nombre: "password", etiqueta: "Nueva contraseña", tipo: "password", autoComplete: "new-password" },
            { nombre: "confirmacion", etiqueta: "Repítela", tipo: "password", autoComplete: "new-password" },
          ]}
          boton="Guardar contraseña"
          botonCargando="Guardando…"
        />
      </CardContent>
    </Card>
  );
}
