import { AlertTriangle, CheckCircle2, Clock } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { Encabezado } from "@/components/app/encabezado";
import { ColumnasConsultas } from "@/components/graficas/columnas-consultas";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { fechaHora } from "@/lib/formato";
import { armarMonitor, type FilaConsultas, MINUTOS_POR_CONSULTA, NOMBRE_FUENTE, tiempoLegible } from "@/lib/monitor-consultas";
import { inicioDelDiaBogota } from "@/lib/robot-tiempo";
import { obtenerSesion } from "@/lib/sesion";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Consultas" };

const DIAS = 30;

function Cifra({ etiqueta, valor, detalle, href }: { etiqueta: string; valor: string; detalle?: string; href?: string }) {
  const contenido = (
    <>
      <p className="text-sm text-muted-foreground">{etiqueta}</p>
      <p className="mt-1 text-3xl font-semibold tabular-nums">{valor}</p>
      {detalle && <p className="mt-1 text-xs text-muted-foreground">{detalle}</p>}
    </>
  );
  const clase = "rounded-xl border bg-card p-4 shadow-xs";
  return href ? (
    <Link href={href} className={`${clase} transition-colors hover:bg-accent`}>
      {contenido}
    </Link>
  ) : (
    <div className={clase}>{contenido}</div>
  );
}

export default async function ConsultasPage() {
  const { perfil } = await obtenerSesion();
  // Solo el administrador del bufete ve el monitor
  if (perfil.rol !== "admin") notFound();
  const supabase = await createClient();

  const inicioHoy = inicioDelDiaBogota();
  const hoy = new Date().toLocaleDateString("en-CA", { timeZone: "America/Bogota" });
  const desde = new Date(Date.parse(`${hoy}T00:00:00-05:00`) - (DIAS - 1) * 86_400_000);

  const activos = () => supabase.from("procesos").select("id", { count: "exact", head: true }).eq("archivado", false);
  const [{ data: filas, error }, { count: totalActivos }, { count: alDiaHoy }, { count: noEncontradosHoy }, { count: noConsultados }, { data: ultima }] = await Promise.all([
    supabase.rpc("consultas_por_dia", { p_desde: desde.toISOString() }),
    activos(),
    // Consultado hoy = la fuente respondió hoy (con datos o diciendo que no lo encuentra)
    activos().in("estado_consulta", ["ok", "no_encontrado"]).gte("ultima_consulta", inicioHoy.toISOString()),
    activos().eq("estado_consulta", "no_encontrado").gte("ultima_consulta", inicioHoy.toISOString()),
    activos().eq("estado_consulta", "error"),
    supabase.from("procesos").select("ultima_consulta").eq("archivado", false).not("ultima_consulta", "is", null).order("ultima_consulta", { ascending: false }).limit(1),
  ]);

  const monitor = armarMonitor((filas ?? []) as FilaConsultas[], hoy, DIAS);
  const { totales } = monitor;
  const pendientesHoy = Math.max((totalActivos ?? 0) - (alDiaHoy ?? 0) - (noConsultados ?? 0), 0);
  const ultimaConsulta = ultima?.[0]?.ultima_consulta ?? null;

  return (
    <>
      <Encabezado
        titulo="Consultas"
        descripcion="Qué tan bien está vigilando Walaw tus procesos en las fuentes judiciales. Las consultas no tienen costo adicional."
      />

      {error && (
        <p className="mb-4 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-100">
          No pudimos cargar el historial de consultas. Intenta de nuevo en unos minutos.
        </p>
      )}

      <section aria-labelledby="hoy" className="mb-6">
        <h2 id="hoy" className="mb-3 text-base font-semibold">
          Revisión de hoy
        </h2>
        <ul className="grid gap-3 sm:grid-cols-3">
          <li className="flex items-start gap-3 rounded-xl border bg-card p-4 shadow-xs">
            <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-emerald-700 dark:text-emerald-400" aria-hidden />
            <div>
              <p className="text-sm text-muted-foreground">Consultados hoy</p>
              <p className="text-2xl font-semibold tabular-nums">{(alDiaHoy ?? 0).toLocaleString("es-CO")}</p>
              {(noEncontradosHoy ?? 0) > 0 && (
                <p className="text-xs text-muted-foreground" data-prueba="no-encontrados-hoy">
                  {noEncontradosHoy === 1 ? "1 no aparece en la fuente" : `${(noEncontradosHoy ?? 0).toLocaleString("es-CO")} no aparecen en la fuente`}
                </p>
              )}
            </div>
          </li>
          <li className="rounded-xl border bg-card shadow-xs">
            <Link href="/app/procesos/no-consultados" className="flex items-start gap-3 rounded-xl p-4 transition-colors hover:bg-accent">
              <AlertTriangle className="mt-0.5 size-5 shrink-0 text-red-700 dark:text-red-400" aria-hidden />
              <div>
                <p className="text-sm text-muted-foreground">No consultados</p>
                <p className="text-2xl font-semibold tabular-nums">{(noConsultados ?? 0).toLocaleString("es-CO")}</p>
                <p className="text-xs text-muted-foreground">La fuente falló; Walaw lo reintenta.</p>
              </div>
            </Link>
          </li>
          <li className="flex items-start gap-3 rounded-xl border bg-card p-4 shadow-xs">
            <Clock className="mt-0.5 size-5 shrink-0 text-muted-foreground" aria-hidden />
            <div>
              <p className="text-sm text-muted-foreground">Sin consultar todavía hoy</p>
              <p className="text-2xl font-semibold tabular-nums">{pendientesHoy.toLocaleString("es-CO")}</p>
              <p className="text-xs text-muted-foreground">Entran en la próxima revisión.</p>
            </div>
          </li>
        </ul>
        <p className="mt-2 text-xs text-muted-foreground">
          {(totalActivos ?? 0).toLocaleString("es-CO")} procesos vigilados · última consulta: {ultimaConsulta ? fechaHora(ultimaConsulta) : "todavía ninguna"} ·
          Walaw revisa cada madrugada (desde las 4:00 a. m.) y otra vez hacia las 3:00 p. m.
        </p>
      </section>

      <section aria-labelledby="periodo" className="mb-6">
        <h2 id="periodo" className="mb-3 text-base font-semibold">
          Últimos {DIAS} días
        </h2>
        <div className="grid gap-3 sm:grid-cols-3">
          <Cifra etiqueta="Consultas realizadas" valor={totales.consultas.toLocaleString("es-CO")} detalle="Robot y consultas hechas a mano." />
          <Cifra
            etiqueta="Consultas exitosas"
            valor={`${totales.exito.toLocaleString("es-CO")} %`}
            detalle={`${totales.ok.toLocaleString("es-CO")} con datos · ${totales.error.toLocaleString("es-CO")} fallaron · ${totales.noEncontrado.toLocaleString("es-CO")} no encontradas`}
          />
          <Cifra
            etiqueta="Tiempo ahorrado"
            valor={tiempoLegible(totales.minutosAhorrados)}
            detalle={`Estimado: ${MINUTOS_POR_CONSULTA} minutos por cada proceso que alguien habría consultado a mano.`}
          />
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Consultas por día</CardTitle>
            <CardDescription>Cada columna es un día. Pasa el mouse o usa el teclado para ver el detalle.</CardDescription>
          </CardHeader>
          <CardContent>
            <ColumnasConsultas dias={monitor.dias} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Consultas por fuente</CardTitle>
            <CardDescription>Últimos {DIAS} días.</CardDescription>
          </CardHeader>
          <CardContent>
            {monitor.porFuente.length === 0 ? (
              <p className="text-sm text-muted-foreground">Todavía no hay consultas en este periodo.</p>
            ) : (
              <ul className="divide-y text-sm">
                {monitor.porFuente.map((f) => (
                  <li key={f.fuente} className="py-2">
                    <p className="font-medium">{NOMBRE_FUENTE[f.fuente] ?? f.fuente}</p>
                    <p className="text-muted-foreground">
                      {f.consultas.toLocaleString("es-CO")} consultas · {f.exito.toLocaleString("es-CO")} % exitosas
                      {f.error > 0 && ` · ${f.error.toLocaleString("es-CO")} fallaron`} · {f.promedioSeg.toLocaleString("es-CO")} s en promedio
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
