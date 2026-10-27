import type { Metadata } from "next";
import Link from "next/link";

import { Alerta } from "@/components/ui/alerta";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";

import { registrar } from "../../acciones";
import { FormularioAuth } from "../../formulario";

export const metadata: Metadata = { title: "Invitación" };

type InfoInvitacion = { email: string; bufete: string; rol: string; vigente: boolean };

export default async function InvitacionPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;

  let info: InfoInvitacion | null = null;
  if (isSupabaseConfigured()) {
    const supabase = await createClient();
    const { data } = await supabase.rpc("ver_invitacion", { p_token: token });
    info = (data as InfoInvitacion[] | null)?.[0] ?? null;
  }

  if (!info || !info.vigente) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-xl">Invitación no válida</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4">
          <Alerta tipo="error">
            Este enlace ya se usó, venció (dura 7 días) o no existe. Pídele al administrador de tu bufete que te
            envíe una nueva invitación.
          </Alerta>
          <Link href="/ingresar" className="text-center text-sm text-primary underline-offset-4 hover:underline">
            Ir a ingresar
          </Link>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-xl">Únete a {info.bufete}</CardTitle>
        <CardDescription>
          Te invitaron a Walaw como {info.rol === "admin" ? "administrador" : "abogado"}. Crea tu contraseña para
          entrar.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <FormularioAuth
          accion={registrar}
          ocultos={{ invitacion: token }}
          pedirAceptacion
          campos={[
            { nombre: "nombre", etiqueta: "Tu nombre", autoComplete: "name" },
            { nombre: "email", etiqueta: "Correo", tipo: "email", valor: info.email, soloLectura: true },
            {
              nombre: "password",
              etiqueta: "Contraseña",
              tipo: "password",
              autoComplete: "new-password",
              ayuda: "Mínimo 8 caracteres.",
            },
          ]}
          boton="Unirme"
          botonCargando="Creando cuenta…"
        />
      </CardContent>
    </Card>
  );
}
