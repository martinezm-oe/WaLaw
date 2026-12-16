import { Activity, AlertTriangle, ArrowRight, CalendarDays, Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { Encabezado } from "@/components/app/encabezado";
import { ProximosCompromisos } from "@/components/app/lista-agenda";
import { TerminosEnCurso } from "@/components/app/terminos-en-curso";
import { BarrasHorizontales } from "@/components/graficas/barras-horizontales";
import { ColumnasSemanales, type Semana } from "@/components/graficas/columnas-semanales";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { Proceso } from "@/lib/db/tipos";
import { haceCuanto, radicadoLegible, titulo } from "@/lib/formato";
import { inicioDelDiaBogota } from "@/lib/robot-tiempo";
import { obtenerSesion } from "@/lib/sesion";
import { todasLasFilas } from "@/lib/supabase/paginar";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Inicio" };

const SEMANAS = 12;
const DIA = 86_400_000;

/** Lunes (AAAA-MM-DD) de la semana de una fecha AAAA-MM-DD. */
function lunesDe(fecha: string) {
  const d = new Date(fecha + "T12:00:00Z");
  const dow = (d.getUTCDay() + 6) % 7; // 0 = lunes
  return new Date(d.getTime() - dow * DIA).toISOString().slice(0, 10);
}

function Cifra({
  etiqueta,
  valor,
  detalle,
  href,
  alerta,
}: {
  etiqueta: string;
  valor: number;
  detalle?: string;
  href?: string;
  alerta?: boolean;
}) {
  const contenido = (
    <>
      <p className="text-sm text-muted-foreground">{etiqueta}</p>
      <p className={cn("mt-1 text-3xl font-semibold tabular-nums", alerta && valor > 0 && "text-amber-700 dark:text-amber-400")}>
        {valor.toLocaleString("es-CO")}
      </p>
      {detalle && <p className="mt-1 text-xs text-muted-foreground">{detalle}</p>}
    </>
  );
  const clase = "rounded-xl border bg-card p-4 shadow-xs";
  return href ? (
    <Link href={href} className={cn(clase, "transition-colors hover:bg-accent")}>
      {contenido}
    </Link>
  ) : (
    <div className={clase}>{contenido}</div>
  );
}

export default async function InicioPage() {
  const { perfil } = await obtenerSesion();
  const supabase = await createClient();

  const hoy = inicioDelDiaBogota();
  const hace7 = new Date(Date.now() - 7 * DIA);
  const hoyFecha = new Date().toLocaleDateString("en-CA", { timeZone: "America/Bogota" });
  const primerLunes = new Date(new Date(lunesDe(hoyFecha) + "T12:00:00Z").getTime() - (SEMANAS - 1) * 7 * DIA)
    .toISOString()
    .slice(0, 10);
  const hace30 = new Date(Date.now() - 30 * DIA).toISOString().slice(0, 10);

  const [{ data: procesosData }, { data: usuarios }, { count: nuevasHoy }, { count: nuevasSemana }, { data: fechas }] =
    await Promise.all([
      todasLasFilas((desde, hasta) =>
        supabase
          .from("procesos")
          .select("id, alias, radicado, despacho, responsable_id, fuente, fecha_ultima_actuacion, estado_consulta, ultimo_cambio")
          .eq("archivado", false)
          .order("id")
          .range(desde, hasta)
      ),
      supabase.from("usuarios").select("id, nombre").order("nombre"),
      supabase.from("actuaciones").select("id", { count: "exact", head: true }).eq("es_nueva", true).gte("creada_en", hoy.toISOString()),
      supabase.from("actuaciones").select("id", { count: "exact", head: true }).eq("es_nueva", true).gte("creada_en", hace7.toISOString()),
      todasLasFilas((desde, hasta) =>
        supabase.from("actuaciones").select("fecha").gte("fecha", primerLunes).order("id").range(desde, hasta)
      ),
    ]);

  const procesos = (procesosData ?? []) as Pick<
    Proceso,
    "id" | "alias" | "radicado" | "despacho" | "responsable_id" | "fuente" | "fecha_ultima_actuacion" | "estado_consulta" | "ultimo_cambio"
  >[];

  if (procesos.length === 0) {
    return (
      <>
        <Encabezado titulo={`Hola, ${perfil.nombre.split(" ")[0]}`} />
        <Card className="max-w-xl">
          <CardHeader>
            <CardTitle>Empieza registrando tus procesos</CardTitle>
            <CardDescription>
              Agrega un radicado o sube tu lista en Excel. Walaw los busca de inmediato en la Rama Judicial, los revisa cada
              madrugada y cada tarde, y te avisa cuando haya actuaciones nuevas, antes de las 8:00 a. m.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild>
              <Link href="/app/procesos/nuevo">
                <Plus aria-hidden /> Registrar procesos
              </Link>
            </Button>
          </CardContent>
        </Card>
      </>
    );
  }

  const quietos = procesos.filter((p) => p.fecha_ultima_actuacion && p.fecha_ultima_actuacion < hace30);
  const noConsultados = procesos.filter((p) => p.estado_consulta === "error");

  // Actuaciones por semana (fecha del juzgado), últimas 12 semanas
  const conteo = new Map<string, number>();
  for (const f of fechas ?? []) if (f.fecha) conteo.set(lunesDe(f.fecha), (conteo.get(lunesDe(f.fecha)) ?? 0) + 1);
  const semanas: Semana[] = Array.from({ length: SEMANAS }, (_, i) => {
    const desde = new Date(new Date(primerLunes + "T12:00:00Z").getTime() + i * 7 * DIA).toISOString().slice(0, 10);
    return {
      desde,
      etiqueta: new Date(desde + "T12:00:00Z").toLocaleDateString("es-CO", { day: "numeric", month: "short", timeZone: "UTC" }),
      valor: conteo.get(desde) ?? 0,
    };
  });

  const porResponsable = [
    ...(usuarios ?? []).map((u) => ({
      etiqueta: u.nombre,
      valor: procesos.filter((p) => p.responsable_id === u.id).length,
      href: `/app/procesos?responsable=${u.id}`,
    })),
    { etiqueta: "Sin responsable", valor: procesos.filter((p) => !p.responsable_id).length, href: "/app/procesos?responsable=sin" },
  ]
    .filter((f) => f.valor > 0)
    .sort((a, b) => b.valor - a.valor);

  const porFuente = [
    { etiqueta: "Rama Judicial (CPNU)", valor: procesos.filter((p) => p.fuente === "cpnu").length, href: "/app/procesos?fuente=cpnu" },
    { etiqueta: "SAMAI", valor: procesos.filter((p) => p.fuente === "samai").length, href: "/app/procesos?fuente=samai" },
  ].filter((f) => f.valor > 0);

  const recientes = procesos
    .filter((p) => p.ultimo_cambio)
    .sort((a, b) => (b.ultimo_cambio ?? "").localeCompare(a.ultimo_cambio ?? ""))
    .slice(0, 5);

  return (
    <>
      <Encabezado titulo={`Hola, ${perfil.nombre.split(" ")[0]}`} descripcion="Así van los procesos de tu bufete.">
        {perfil.rol === "admin" && (
          <Button variant="outline" size="sm" asChild>
            <Link href="/app/consultas">
              <Activity aria-hidden /> Monitor de consultas
            </Link>
          </Button>
        )}
      </Encabezado>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <div className="col-span-2 rounded-xl border bg-card p-4 shadow-xs lg:col-span-1">
          <p className="text-sm text-muted-foreground">Procesos vigilados</p>
          <p className="mt-1 text-5xl font-semibold tabular-nums">{procesos.length.toLocaleString("es-CO")}</p>
        </div>
        <Cifra etiqueta="Cambios hoy" valor={nuevasHoy ?? 0} detalle="Actuaciones nuevas" href="/app/notificaciones" />
        <Cifra etiqueta="Cambios en 7 días" valor={nuevasSemana ?? 0} detalle="Actuaciones nuevas" />
        <Cifra etiqueta="Sin movimiento" valor={quietos.length} detalle="Más de 30 días" />
        <Cifra
          etiqueta="No consultados"
          valor={noConsultados.length}
          detalle="En la última revisión"
          href={noConsultados.length > 0 ? "/app/procesos/no-consultados" : undefined}
          alerta
        />
      </div>

      {noConsultados.length > 0 && (
        <Link
          href="/app/procesos/no-consultados"
          className="mt-3 flex items-center gap-2 rounded-lg border border-amber-600/30 bg-amber-50 px-3 py-2 text-sm text-amber-900 hover:bg-amber-100 dark:bg-amber-950 dark:text-amber-200"
        >
          <AlertTriangle className="size-4 shrink-0" aria-hidden />
          La fuente no respondió para {noConsultados.length} {noConsultados.length === 1 ? "proceso" : "procesos"}. Walaw lo reintenta
          solo.
          <ArrowRight className="ml-auto size-4" aria-hidden />
        </Link>
      )}

      <Link
        href="/app/semana"
        className="mt-3 flex items-center gap-2 rounded-lg border bg-card px-3 py-2 text-sm shadow-xs transition-colors hover:bg-accent"
      >
        <CalendarDays className="size-4 shrink-0 text-muted-foreground" aria-hidden />
        <span>
          <strong>Tu semana:</strong> {(nuevasSemana ?? 0).toLocaleString("es-CO")}{" "}
          {nuevasSemana === 1 ? "cambio" : "cambios"} en el bufete en los últimos 7 días y el tiempo que te ahorró Walaw.
        </span>
        <ArrowRight className="ml-auto size-4 shrink-0" aria-hidden />
      </Link>

      <div className="mt-6 grid gap-6 lg:grid-cols-[2fr_1fr] [&>*]:min-w-0">
        <Card>
          <CardHeader>
            <CardTitle>Actuaciones por semana</CardTitle>
            <CardDescription>Movimientos registrados por los juzgados en tus procesos, últimas 12 semanas.</CardDescription>
          </CardHeader>
          <CardContent>
            <ColumnasSemanales semanas={semanas} unidad={["actuación", "actuaciones"]} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Últimos cambios</CardTitle>
            <CardDescription>Procesos con actuaciones nuevas detectadas.</CardDescription>
          </CardHeader>
          <CardContent>
            {recientes.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Aún no hay cambios detectados. El robot revisa cada madrugada y cada tarde.{" "}
                <Link href="/app/notificaciones" className="font-medium text-foreground underline underline-offset-4">
                  Ver lo más reciente en tus procesos
                </Link>
              </p>
            ) : (
              <ul className="grid gap-3 [&>*]:min-w-0">
                {recientes.map((p) => (
                  <li key={p.id}>
                    <Link href={`/app/procesos/${p.id}`} className="block hover:underline">
                      <p className="truncate text-sm font-medium">{p.alias || titulo(p.despacho) || radicadoLegible(p.radicado)}</p>
                    </Link>
                    <p className="text-xs text-muted-foreground" data-prueba="ultimo-cambio">
                      {(p.alias || p.despacho) && <span className="whitespace-nowrap tabular-nums">{radicadoLegible(p.radicado)} · </span>}
                      Detectado {haceCuanto(p.ultimo_cambio)}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <ProximosCompromisos />

        <TerminosEnCurso />

        <Card>
          <CardHeader>
            <CardTitle>Procesos por responsable</CardTitle>
          </CardHeader>
          <CardContent>
            <BarrasHorizontales filas={porResponsable} vacio="Sin procesos asignados." />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Procesos por fuente</CardTitle>
          </CardHeader>
          <CardContent>
            <BarrasHorizontales filas={porFuente} vacio="Sin procesos." />
          </CardContent>
        </Card>
      </div>
    </>
  );
}
