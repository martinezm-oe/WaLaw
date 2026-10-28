import { BellOff, CheckCheck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { Encabezado } from "@/components/app/encabezado";
import { Button } from "@/components/ui/button";
import { fechaCorta, radicadoLegible, titulo } from "@/lib/formato";
import { obtenerSesion } from "@/lib/sesion";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

import { marcarTodasLeidas } from "./acciones";

export const metadata: Metadata = { title: "Avisos" };

type Aviso = {
  id: string;
  leida: boolean;
  creada_en: string;
  proceso: { id: string; alias: string | null; radicado: string; despacho: string | null } | null;
  actuacion: { fecha: string | null; actuacion: string; anotacion: string | null } | null;
};

function diaDe(iso: string) {
  const d = new Date(iso);
  const hoy = new Date();
  const ayer = new Date(Date.now() - 86_400_000);
  const k = (x: Date) => x.toLocaleDateString("en-CA", { timeZone: "America/Bogota" });
  if (k(d) === k(hoy)) return "Hoy";
  if (k(d) === k(ayer)) return "Ayer";
  const t = d.toLocaleDateString("es-CO", { weekday: "long", day: "numeric", month: "long", timeZone: "America/Bogota" });
  return t.charAt(0).toUpperCase() + t.slice(1);
}

export default async function AvisosPage({ searchParams }: { searchParams: Promise<{ ver?: string }> }) {
  const { ver } = await searchParams;
  const soloSinLeer = ver === "sin-leer";
  const { perfil } = await obtenerSesion();
  const supabase = await createClient();

  let consulta = supabase
    .from("notificaciones")
    .select("id, leida, creada_en, proceso:procesos(id, alias, radicado, despacho), actuacion:actuaciones(fecha, actuacion, anotacion)")
    .eq("usuario_id", perfil.id)
    .order("creada_en", { ascending: false })
    .limit(200);
  if (soloSinLeer) consulta = consulta.eq("leida", false);
  const { data } = await consulta;
  const avisos = ((data ?? []) as unknown as Aviso[]).filter((a) => a.proceso && a.actuacion);
  const sinLeer = avisos.filter((a) => !a.leida).length;

  const grupos: { dia: string; items: Aviso[] }[] = [];
  for (const a of avisos) {
    const dia = diaDe(a.creada_en);
    if (grupos.at(-1)?.dia !== dia) grupos.push({ dia, items: [] });
    grupos.at(-1)!.items.push(a);
  }

  return (
    <>
      <Encabezado titulo="Avisos" descripcion="Actuaciones nuevas en los procesos que tienes a cargo.">
        {sinLeer > 0 && (
          <form action={marcarTodasLeidas}>
            <Button variant="outline" size="sm">
              <CheckCheck aria-hidden /> Marcar todas como leídas
            </Button>
          </form>
        )}
      </Encabezado>

      <div className="mb-4 flex gap-1 text-sm" role="tablist">
        {[
          { href: "/app/notificaciones", texto: "Todos", activo: !soloSinLeer },
          { href: "/app/notificaciones?ver=sin-leer", texto: "Sin leer", activo: soloSinLeer },
        ].map((t) => (
          <Link
            key={t.href}
            href={t.href}
            role="tab"
            aria-selected={t.activo}
            className={cn("rounded-full px-3 py-1", t.activo ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-accent")}
          >
            {t.texto}
          </Link>
        ))}
      </div>

      {avisos.length === 0 ? (
        <div className="rounded-lg border border-dashed p-10 text-center">
          <BellOff className="mx-auto size-6 text-muted-foreground" aria-hidden />
          <p className="mt-2 font-medium">{soloSinLeer ? "No tienes avisos sin leer." : "Aún no hay avisos."}</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Cuando el robot detecte una actuación nueva en tus procesos, aparecerá aquí y te llegará por correo antes de las 8:00 a. m.
          </p>
        </div>
      ) : (
        <div className="grid gap-6 [&>*]:min-w-0">
          {grupos.map((g) => (
            <section key={g.dia}>
              <h2 className="mb-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">{g.dia}</h2>
              <ul className="divide-y rounded-lg border">
                {g.items.map((a) => (
                  <li key={a.id}>
                    <Link
                      href={`/app/procesos/${a.proceso!.id}`}
                      className={cn("flex gap-3 p-3 transition-colors hover:bg-accent", !a.leida && "bg-primary/5")}
                    >
                      <span
                        className={cn("mt-1.5 size-2 shrink-0 rounded-full", a.leida ? "bg-transparent" : "bg-primary")}
                        aria-label={a.leida ? undefined : "Sin leer"}
                      />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">
                          {a.proceso!.alias || titulo(a.proceso!.despacho) || radicadoLegible(a.proceso!.radicado)}
                        </p>
                        <p className={cn("text-sm", !a.leida && "font-semibold")}>{a.actuacion!.actuacion}</p>
                        {a.actuacion!.anotacion && <p className="truncate text-sm text-muted-foreground">{a.actuacion!.anotacion}</p>}
                        <p className="mt-0.5 text-xs text-muted-foreground">Actuación del {fechaCorta(a.actuacion!.fecha)}</p>
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </>
  );
}
