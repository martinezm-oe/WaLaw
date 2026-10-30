import { LogOut } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";

import { salir } from "@/app/(auth)/acciones";
import { MenuInferior, MenuLateral } from "@/components/app/navegacion";
import { Recorrido } from "@/components/app/recorrido";
import { Logo } from "@/components/marca/logo";
import { Alerta } from "@/components/ui/alerta";
import { Button } from "@/components/ui/button";
import { esDueno } from "@/lib/dueno";
import { fechaCorta } from "@/lib/formato";
import { diasDePrueba, diasDeSuscripcion, obtenerSesion, organizacionActiva } from "@/lib/sesion";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  if (!isSupabaseConfigured()) {
    return (
      <main className="mx-auto max-w-lg px-4 py-16">
        <Logo />
        <Alerta tipo="info" className="mt-8">
          Walaw está en <strong>modo demo</strong>: falta conectar la base de datos (Supabase). Cuando se
          agreguen las llaves en Vercel, esta sección pedirá iniciar sesión.
        </Alerta>
      </main>
    );
  }

  const { perfil, organizacion, email } = await obtenerSesion();
  const supabase = await createClient();
  const { count: noLeidas } = await supabase
    .from("notificaciones")
    .select("id", { count: "exact", head: true })
    .eq("leida", false);

  const dias = diasDePrueba(organizacion);
  const enPrueba = organizacion.estado_suscripcion === "prueba";
  const activa = organizacionActiva(organizacion);
  const diasPagados = diasDeSuscripcion(organizacion);

  return (
    <div className="min-h-dvh md:grid md:grid-cols-[240px_1fr] print:block">
      <aside className="hidden border-r bg-muted/30 md:flex md:flex-col md:gap-6 md:p-4 print:hidden">
        <Logo href="/app" className="px-2" />
        <MenuLateral noLeidas={noLeidas ?? 0} dueno={esDueno(email)} admin={perfil.rol === "admin"} />
        <div className="mt-auto grid grid-cols-1 gap-2 border-t pt-4">
          <div className="min-w-0 px-2 text-sm">
            <p className="truncate font-medium">{perfil.nombre}</p>
            <p className="line-clamp-2 break-words text-xs text-muted-foreground" data-prueba="bufete-lateral">
              {organizacion.nombre}
            </p>
          </div>
          <form action={salir}>
            <Button variant="ghost" size="sm" className="w-full justify-start text-muted-foreground">
              <LogOut aria-hidden /> Salir
            </Button>
          </form>
        </div>
      </aside>

      <div className="flex min-w-0 flex-col">
        <header className="flex items-center justify-between border-b px-4 py-3 md:hidden print:hidden">
          <Logo href="/app" />
          <span className="max-w-[50%] truncate text-xs text-muted-foreground">{organizacion.nombre}</span>
        </header>

        {/* Avisos de la suscripción: no salen al imprimir (p. ej. el informe del proceso) */}
        <div className="print:hidden">
          {!activa ? (
            <div role="alert" className="bg-red-50 px-4 py-2 text-center text-sm text-red-800 dark:bg-red-950 dark:text-red-100">
              <strong>{enPrueba ? "Tu periodo de prueba terminó." : "Tu suscripción no está activa."}</strong> Walaw dejó de vigilar
              tus procesos y no enviará avisos. Tus datos siguen guardados.{" "}
              <Link href="/planes" className="font-medium underline underline-offset-4">
                Ver planes
              </Link>
            </div>
          ) : diasPagados !== null && diasPagados <= 7 ? (
            <div className="bg-amber-100 px-4 py-2 text-center text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-100">
              Tu suscripción vence el <strong>{fechaCorta(organizacion.suscripcion_hasta)}</strong>. Renuévala para que Walaw siga
              vigilando tus procesos.{" "}
              <Link href="/planes" className="font-medium underline underline-offset-4">
                Ver planes
              </Link>
            </div>
          ) : (
            enPrueba && (
              <div
                className={
                  dias <= 3
                    ? "bg-amber-100 px-4 py-2 text-center text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-100"
                    : "bg-primary/5 px-4 py-2 text-center text-sm"
                }
              >
                Te {dias === 1 ? "queda" : "quedan"} <strong>{dias} {dias === 1 ? "día" : "días"}</strong> de prueba.{" "}
                <Link href="/planes" className="font-medium text-primary underline-offset-4 hover:underline">
                  Ver planes
                </Link>
              </div>
            )
          )}
        </div>

        <main className="flex-1 px-4 pt-6 pb-24 md:px-8 md:pb-10 print:p-0">{children}</main>
      </div>

      <MenuInferior noLeidas={noLeidas ?? 0} />
      <Suspense fallback={null}>
        <Recorrido primeraVez={perfil.bienvenida_vista_en === null} />
      </Suspense>
    </div>
  );
}
