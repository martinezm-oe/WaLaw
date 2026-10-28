import type { Metadata } from "next";

import { Encabezado } from "@/components/app/encabezado";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { Invitacion, Usuario } from "@/lib/db/tipos";
import { cupoUsuarios } from "@/lib/cupos";
import { obtenerSesion } from "@/lib/sesion";
import { createClient } from "@/lib/supabase/server";

import { cambiarRol, cancelarInvitacion, retirarUsuario } from "./acciones";
import { FormularioInvitar } from "./formulario-invitar";

export const metadata: Metadata = { title: "Equipo" };

const fecha = (s: string) =>
  new Date(s).toLocaleDateString("es-CO", { day: "numeric", month: "short", timeZone: "America/Bogota" });

export default async function EquipoPage() {
  const { perfil, organizacion } = await obtenerSesion();
  const esAdmin = perfil.rol === "admin";
  const supabase = await createClient();
  const cupo = await cupoUsuarios(supabase, organizacion);

  const [{ data: usuarios }, { data: invitaciones }] = await Promise.all([
    supabase.from("usuarios").select("*").order("creado_en"),
    esAdmin
      ? supabase.from("invitaciones").select("*").is("aceptada_en", null).order("creada_en", { ascending: false })
      : Promise.resolve({ data: [] as Invitacion[] }),
  ]);

  return (
    <>
      <Encabezado
        titulo="Equipo"
        descripcion={
          Number.isFinite(cupo.limite)
            ? `Las personas de tu bufete que usan Walaw · ${cupo.usados} de ${cupo.limite} en tu plan (incluye invitaciones pendientes).`
            : "Las personas de tu bufete que usan Walaw."
        }
      />

      <div className="grid gap-6 [&>*]:min-w-0">
        {esAdmin && (
          <Card>
            <CardHeader>
              <CardTitle>Invitar a un abogado</CardTitle>
              <CardDescription>Le llegará un enlace para crear su contraseña. Vence en 7 días.</CardDescription>
            </CardHeader>
            <CardContent>
              <FormularioInvitar />
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader>
            <CardTitle>Miembros ({usuarios?.length ?? 0})</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="divide-y">
              {(usuarios as Usuario[] | null)?.map((u) => (
                <li key={u.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="truncate font-medium">
                      {u.nombre} {u.id === perfil.id && <span className="text-muted-foreground">(tú)</span>}
                    </p>
                    <p className="truncate text-sm text-muted-foreground">{u.email}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="rounded-full bg-secondary px-2 py-0.5 text-xs font-medium">
                      {u.rol === "admin" ? "Administrador" : "Abogado"}
                    </span>
                    {esAdmin && u.id !== perfil.id && (
                      <>
                        <form action={cambiarRol}>
                          <input type="hidden" name="id" value={u.id} />
                          <input type="hidden" name="rol" value={u.rol === "admin" ? "abogado" : "admin"} />
                          <Button size="sm" variant="ghost">
                            {u.rol === "admin" ? "Quitar admin" : "Hacer admin"}
                          </Button>
                        </form>
                        <form action={retirarUsuario}>
                          <input type="hidden" name="id" value={u.id} />
                          <Button size="sm" variant="ghost" className="text-destructive">
                            Retirar
                          </Button>
                        </form>
                      </>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>

        {esAdmin && (invitaciones?.length ?? 0) > 0 && (
          <Card>
            <CardHeader>
              <CardTitle>Invitaciones pendientes</CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="divide-y">
                {(invitaciones as Invitacion[]).map((i) => (
                  <li key={i.id} className="flex items-center justify-between gap-2 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{i.email}</p>
                      <p className="text-xs text-muted-foreground">
                        {new Date(i.expira_en) < new Date() ? "Vencida" : `Vence el ${fecha(i.expira_en)}`}
                      </p>
                    </div>
                    <form action={cancelarInvitacion}>
                      <input type="hidden" name="id" value={i.id} />
                      <Button size="sm" variant="ghost">
                        Cancelar
                      </Button>
                    </form>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        )}
      </div>
    </>
  );
}
