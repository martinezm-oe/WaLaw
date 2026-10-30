import { ArrowRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { Encabezado } from "@/components/app/encabezado";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { haceCuanto, radicadoLegible, titulo } from "@/lib/formato";
import { MINUTOS_POR_CONSULTA, tiempoLegible } from "@/lib/monitor-consultas";
import { type ProcesoSemana, resumirSemana } from "@/lib/resumen-semana";
import { obtenerSesion } from "@/lib/sesion";
import { todasLasFilas } from "@/lib/supabase/paginar";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Tu semana" };

const DIA = 86_400_000;
const nombreDe = (p: ProcesoSemana) => p.alias || titulo(p.despacho) || radicadoLegible(p.radicado);
const fechaLarga = (d: Date) => d.toLocaleDateString("es-CO", { day: "numeric", month: "short", timeZone: "America/Bogota" }).replace(".", "");
const plural = (n: number, uno: string, varios: string) => `${n.toLocaleString("es-CO")} ${n === 1 ? uno : varios}`;

function Cifra({ etiqueta, valor, detalle }: { etiqueta: string; valor: string; detalle?: string }) {
  return (
    <div className="rounded-xl border bg-card p-4 shadow-xs">
      <p className="text-sm text-muted-foreground">{etiqueta}</p>
      <p className="mt-1 text-3xl font-semibold tabular-nums">{valor}</p>
      {detalle && <p className="mt-1 text-xs text-muted-foreground">{detalle}</p>}
    </div>
  );
}

export default async function SemanaPage() {
  const { perfil } = await obtenerSesion();
  const supabase = await createClient();
  const ahora = new Date();
  const hace7 = new Date(ahora.getTime() - 7 * DIA);
  const hace30 = new Date(ahora.getTime() - 30 * DIA).toISOString().slice(0, 10);

  const [{ data: procesos }, { data: nuevas }, { data: usuarios }, { data: consultas }] = await Promise.all([
    todasLasFilas((desde, hasta) =>
      supabase
        .from("procesos")
        .select("id, alias, radicado, despacho, responsable_id, estado_consulta, fecha_ultima_actuacion")
        .eq("archivado", false)
        .order("id")
        .range(desde, hasta)
    ),
    todasLasFilas((desde, hasta) =>
      supabase.from("actuaciones").select("proceso_id").eq("es_nueva", true).gte("creada_en", hace7.toISOString()).order("id").range(desde, hasta)
    ),
    supabase.from("usuarios").select("id, nombre").order("nombre"),
    supabase.rpc("consultas_por_dia", { p_desde: hace7.toISOString() }),
  ]);

  const nuevasPorProceso = new Map<string, number>();
  for (const a of nuevas ?? []) nuevasPorProceso.set(a.proceso_id, (nuevasPorProceso.get(a.proceso_id) ?? 0) + 1);
  const filas = (consultas ?? []) as { resultado: string; total: number }[];
  const r = resumirSemana({
    procesos: (procesos ?? []) as ProcesoSemana[],
    nuevasPorProceso,
    usuarios: usuarios ?? [],
    yo: perfil.id,
    hace30,
    consultas: filas.reduce((s, f) => s + Number(f.total), 0),
    consultasOk: filas.filter((f) => f.resultado === "ok").reduce((s, f) => s + Number(f.total), 0),
  });
  const esAdmin = perfil.rol === "admin";

  return (
    <>
      <Encabezado
        titulo="Tu semana"
        descripcion={`Lo que pasó en tus procesos en los últimos 7 días (del ${fechaLarga(hace7)} al ${fechaLarga(ahora)}).`}
      />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Cifra
          etiqueta="Cambios que recibiste"
          valor={r.misNuevas.toLocaleString("es-CO")}
          detalle={r.mios.length > 0 ? `En ${plural(r.mios.length, "proceso tuyo", "procesos tuyos")}` : "En los procesos a tu cargo"}
        />
        <Cifra
          etiqueta="Cambios en el bufete"
          valor={r.totalNuevas.toLocaleString("es-CO")}
          detalle={`En ${plural(r.conMovimiento.length, "proceso", "procesos")} de ${r.vigilados.toLocaleString("es-CO")} vigilados`}
        />
        <Cifra etiqueta="Consultas realizadas" valor={r.consultas.toLocaleString("es-CO")} detalle="Revisiones de Walaw en las fuentes judiciales" />
        <Cifra
          etiqueta="Tiempo que ganaste"
          valor={tiempoLegible(r.minutosGanados)}
          detalle={`Estimado: ${MINUTOS_POR_CONSULTA} minutos por cada proceso que no tuviste que consultar a mano`}
        />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2 [&>*]:min-w-0">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Tus procesos con movimiento</CardTitle>
            <CardDescription>Actuaciones nuevas detectadas en los procesos a tu cargo.</CardDescription>
          </CardHeader>
          <CardContent>
            {r.mios.length === 0 ? (
              <p className="text-sm text-muted-foreground">Tus procesos no tuvieron actuaciones nuevas esta semana.</p>
            ) : (
              <ul className="divide-y text-sm">
                {r.mios.map(({ proceso, nuevas: n }) => (
                  <li key={proceso.id}>
                    <Link href={`/app/procesos/${proceso.id}`} className="flex items-center gap-3 py-2 hover:underline">
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">{nombreDe(proceso)}</span>
                        {(proceso.alias || proceso.despacho) && (
                          <span className="block text-xs text-muted-foreground tabular-nums" data-prueba="radicado-semana">
                            {radicadoLegible(proceso.radicado)}
                          </span>
                        )}
                      </span>
                      <span className="shrink-0 text-muted-foreground tabular-nums">{plural(n, "actuación", "actuaciones")}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        {esAdmin && (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Resumen del bufete</CardTitle>
              <CardDescription>Lo que conviene revisar con el equipo.</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-5 text-sm">
              <ul className="divide-y">
                <li className="flex justify-between gap-3 py-2">
                  <span>Sin movimiento hace más de 30 días</span>
                  <strong className="tabular-nums">{r.quietos.length}</strong>
                </li>
                <li>
                  <Link href="/app/procesos/no-consultados" className="flex justify-between gap-3 py-2 hover:underline">
                    <span>No consultados en la última revisión</span>
                    <strong className="tabular-nums">{r.noConsultados.length}</strong>
                  </Link>
                </li>
                <li>
                  <Link href="/app/procesos?responsable=sin" className="flex justify-between gap-3 py-2 hover:underline">
                    <span>Sin responsable asignado</span>
                    <strong className="tabular-nums">{r.sinResponsable.length}</strong>
                  </Link>
                </li>
              </ul>

              {r.porAbogado.length > 0 && (
                <div>
                  <h2 className="mb-1 font-medium">Movimiento por abogado</h2>
                  <ul className="divide-y">
                    {r.porAbogado.map(({ usuario, procesos: n }) => (
                      <li key={usuario.id} className="flex justify-between gap-3 py-2">
                        <span className="min-w-0 truncate">{usuario.nombre}</span>
                        <span className="shrink-0 text-muted-foreground tabular-nums">{plural(n, "proceso", "procesos")}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {r.quietos.length > 0 && (
                <div>
                  <h2 className="mb-1 font-medium">Llevan más tiempo quietos</h2>
                  <ul className="divide-y">
                    {r.quietos.slice(0, 5).map((p) => (
                      <li key={p.id}>
                        <Link href={`/app/procesos/${p.id}`} className="block py-2 hover:underline">
                          <span className="block truncate">{nombreDe(p)}</span>
                          <span className="block text-xs text-muted-foreground tabular-nums" data-prueba="quieto-semana">
                            {(p.alias || p.despacho) && <>{radicadoLegible(p.radicado)} · </>}
                            Última actuación {haceCuanto(p.fecha_ultima_actuacion)}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                  {r.quietos.length > 5 && <p className="mt-1 text-xs text-muted-foreground">y {r.quietos.length - 5} más.</p>}
                </div>
              )}
            </CardContent>
          </Card>
        )}
      </div>

      <p className="mt-6 text-xs text-muted-foreground">
        Cada lunes te llega este mismo resumen por correo (si lo tienes activado en{" "}
        <Link href="/app/ajustes" className="underline">
          Ajustes
        </Link>
        ).{" "}
        <Link href="/app/notificaciones" className="inline-flex items-center gap-1 underline">
          Ver todos los avisos <ArrowRight className="size-3" aria-hidden />
        </Link>
      </p>
    </>
  );
}
