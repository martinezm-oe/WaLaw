import { AlertTriangle } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { CargandoEnlace } from "@/components/app/cargando-enlace";
import { Encabezado } from "@/components/app/encabezado";
import { Alerta } from "@/components/ui/alerta";
import type { Proceso } from "@/lib/db/tipos";
import { fechaHora, radicadoLegible, titulo } from "@/lib/formato";
import { obtenerSesion, organizacionActiva } from "@/lib/sesion";
import { createClient } from "@/lib/supabase/server";

import { BotonConsultar } from "../[id]/cliente";
import { consultarAhora } from "../acciones";

// La acción de registrar / "Consultar ahora" consulta la Rama Judicial: puede tardar (tope interno de 42 s)
export const maxDuration = 60;
export const metadata: Metadata = { title: "Procesos no consultados" };

export default async function NoConsultadosPage() {
  const { organizacion } = await obtenerSesion();
  const activa = organizacionActiva(organizacion);
  const supabase = await createClient();
  const { data } = await supabase
    .from("procesos")
    .select("*")
    .eq("archivado", false)
    .eq("estado_consulta", "error")
    .order("intentos_fallidos", { ascending: false });
  const procesos = (data ?? []) as Proceso[];

  return (
    <>
      <Link href="/app/procesos" className="mb-2 inline-block text-sm text-muted-foreground hover:underline">
        ← Procesos
      </Link>
      <Encabezado
        titulo="Procesos no consultados"
        descripcion="La fuente no respondió en la última consulta. Walaw los reintenta solo; aquí puedes ver el motivo o reintentar ya."
      />
      {procesos.length === 0 ? (
        <Alerta tipo="exito">Todos tus procesos se consultaron bien en la última revisión. 🎉</Alerta>
      ) : (
        <>
          <Alerta tipo="info" className="mb-4">
            Cuando la Rama Judicial está caída, Walaw <strong>no inventa datos</strong>: deja el proceso como “no
            consultado”, conserva lo que ya tenía y vuelve a intentar (hasta 4 veces cada madrugada, con 10 minutos entre
            intentos).
          </Alerta>
          <ul className="grid gap-2">
            {procesos.map((p) => (
              <li key={p.id} className="flex flex-col gap-3 rounded-lg border p-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <Link href={`/app/procesos/${p.id}`} className="font-medium hover:underline">
                    <CargandoEnlace />
                    {p.alias || titulo(p.despacho) || radicadoLegible(p.radicado)}
                  </Link>
                  <p className="font-mono text-xs text-muted-foreground">{radicadoLegible(p.radicado)}</p>
                  <p className="mt-1 flex items-start gap-1.5 text-sm text-amber-900 dark:text-amber-200">
                    <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
                    {p.error_consulta}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Último intento: {fechaHora(p.ultima_consulta)} · {p.intentos_fallidos}{" "}
                    {p.intentos_fallidos === 1 ? "intento fallido" : "intentos fallidos"}
                  </p>
                </div>
                {activa && (
                  <form action={consultarAhora}>
                    <input type="hidden" name="id" value={p.id} />
                    <BotonConsultar />
                  </form>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
