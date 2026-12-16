import { Plus, Search } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { CargandoEnlace } from "@/components/app/cargando-enlace";
import { Encabezado } from "@/components/app/encabezado";
import { EstadoProceso } from "@/components/app/estado-proceso";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { EstadoConsulta, Proceso } from "@/lib/db/tipos";
import { haceCuanto, radicadoLegible, resumenPartes, titulo } from "@/lib/formato";
import { cupoProcesos } from "@/lib/cupos";
import { obtenerSesion, organizacionActiva } from "@/lib/sesion";
import { createClient } from "@/lib/supabase/server";

import { FilaProceso } from "./fila-proceso";
import { ProcesadorPendientes } from "./procesador-pendientes";
import { SeleccionMasiva } from "./seleccion-masiva";

export const metadata: Metadata = { title: "Procesos" };

const POR_PAGINA = 50;

type Filtros = { q?: string; fuente?: string; responsable?: string; estado?: string; pagina?: string; archivados?: string };
type Fila = Proceso & { responsable: { nombre: string } | null };

export default async function ProcesosPage({ searchParams }: { searchParams: Promise<Filtros> }) {
  const filtros = await searchParams;
  const { perfil, organizacion } = await obtenerSesion();
  const supabase = await createClient();
  const pagina = Math.max(1, Number(filtros.pagina) || 1);
  const cupo = await cupoProcesos(supabase, organizacion);

  let consulta = supabase
    .from("procesos")
    .select("*, responsable:usuarios(nombre)", { count: "exact" })
    .eq("archivado", filtros.archivados === "1");

  // Búsqueda: se limpian caracteres especiales para no romper el filtro
  const q = (filtros.q ?? "").replace(/[,()%*\\]/g, " ").trim();
  if (q) {
    const digitos = q.replace(/[\s.\-]/g, "");
    consulta = /^\d+$/.test(digitos)
      ? consulta.ilike("radicado", `%${digitos}%`)
      : consulta.or(`alias.ilike.%${q}%,despacho.ilike.%${q}%,partes.ilike.%${q}%`);
  }
  if (filtros.fuente === "cpnu" || filtros.fuente === "samai") consulta = consulta.eq("fuente", filtros.fuente);
  if (filtros.responsable === "yo") consulta = consulta.eq("responsable_id", perfil.id);
  else if (filtros.responsable === "sin") consulta = consulta.is("responsable_id", null);
  else if (filtros.responsable) consulta = consulta.eq("responsable_id", filtros.responsable);
  if (filtros.estado && ["ok", "error", "pendiente", "no_encontrado"].includes(filtros.estado)) {
    consulta = consulta.eq("estado_consulta", filtros.estado as EstadoConsulta);
  }

  const [{ data, count }, { data: usuarios }, { count: pendientes }, { count: noConsultados }] = await Promise.all([
    consulta
      .order("ultimo_cambio", { ascending: false, nullsFirst: false })
      .order("fecha_ultima_actuacion", { ascending: false, nullsFirst: false })
      .order("creado_en", { ascending: false })
      .range((pagina - 1) * POR_PAGINA, pagina * POR_PAGINA - 1),
    supabase.from("usuarios").select("id, nombre").order("nombre"),
    supabase
      .from("procesos")
      .select("id", { count: "exact", head: true })
      .eq("estado_consulta", "pendiente")
      .eq("archivado", false),
    supabase.from("procesos").select("id", { count: "exact", head: true }).eq("estado_consulta", "error").eq("archivado", false),
  ]);
  const procesos = (data ?? []) as Fila[];
  const total = count ?? 0;
  const verArchivados = filtros.archivados === "1";
  const hayFiltros = Boolean(q || filtros.fuente || filtros.responsable || filtros.estado || verArchivados);

  const enlacePagina = (n: number) => {
    const p = new URLSearchParams(Object.entries(filtros).filter(([, v]) => v) as [string, string][]);
    p.set("pagina", String(n));
    return `/app/procesos?${p}`;
  };

  return (
    <>
      <Encabezado
        titulo={verArchivados ? "Procesos archivados" : "Procesos"}
        descripcion={
          verArchivados
            ? `${total} archivados (sin vigilancia diaria)`
            : `${total} ${total === 1 ? "proceso vigilado" : "procesos vigilados"} · ${cupo.usados.toLocaleString("es-CO")} de ${cupo.limite.toLocaleString("es-CO")} en tu plan`
        }
      >
        <Button variant="outline" asChild>
          <Link href={verArchivados ? "/app/procesos" : "/app/procesos?archivados=1"}>
            {verArchivados ? "Ver activos" : "Archivados"}
          </Link>
        </Button>
        <Button variant="outline" asChild>
          <Link href="/app/reportes">Reportes</Link>
        </Button>
        <Button variant="outline" asChild>
          <Link href="/app/clientes">Clientes</Link>
        </Button>
        {!verArchivados && (
          <Button variant="outline" asChild>
            <Link href="/app/procesos/verificar">¿Cuáles me faltan?</Link>
          </Button>
        )}
        <Button asChild>
          <Link href="/app/procesos/nuevo">
            <Plus aria-hidden /> Registrar proceso
          </Link>
        </Button>
      </Encabezado>

      <ProcesadorPendientes pendientes={organizacionActiva(organizacion) ? (pendientes ?? 0) : 0} />

      {(noConsultados ?? 0) > 0 && (
        <Link
          href="/app/procesos/no-consultados"
          className="mb-4 flex items-center justify-between gap-2 rounded-lg border border-amber-600/30 bg-amber-50 px-3 py-2 text-sm text-amber-900 hover:bg-amber-100 dark:bg-amber-950 dark:text-amber-200"
        >
          <span>
            <strong>{noConsultados}</strong>{" "}
            {noConsultados === 1 ? "proceso no se pudo consultar" : "procesos no se pudieron consultar"} en la última revisión.
          </span>
          <span className="font-medium whitespace-nowrap">Ver →</span>
        </Link>
      )}

      <form className="mb-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-[1fr_auto_auto_auto_auto]" role="search">
        <div className="relative sm:col-span-2 xl:col-span-1">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <Input
            name="q"
            defaultValue={filtros.q}
            placeholder="Radicado, alias, despacho o parte"
            className="pl-9"
            aria-label="Buscar"
          />
        </div>
        <select
          name="fuente"
          defaultValue={filtros.fuente ?? ""}
          className="h-10 rounded-md border bg-transparent px-3 text-sm"
          aria-label="Fuente"
        >
          <option value="">Todas las fuentes</option>
          <option value="cpnu">Rama Judicial (CPNU)</option>
          <option value="samai">SAMAI</option>
        </select>
        <select
          name="responsable"
          defaultValue={filtros.responsable ?? ""}
          className="h-10 rounded-md border bg-transparent px-3 text-sm"
          aria-label="Responsable"
        >
          <option value="">Todos los responsables</option>
          <option value="yo">Mis procesos</option>
          <option value="sin">Sin responsable</option>
          {(usuarios ?? []).map((u) => (
            <option key={u.id} value={u.id}>
              {u.nombre}
            </option>
          ))}
        </select>
        <select
          name="estado"
          defaultValue={filtros.estado ?? ""}
          className="h-10 rounded-md border bg-transparent px-3 text-sm"
          aria-label="Estado"
        >
          <option value="">Todos los estados</option>
          <option value="ok">Al día</option>
          <option value="error">No consultados</option>
          <option value="pendiente">Pendientes</option>
          <option value="no_encontrado">No encontrados</option>
        </select>
        {verArchivados && <input type="hidden" name="archivados" value="1" />}
        <Button type="submit" variant="secondary">
          Filtrar
        </Button>
      </form>

      <SeleccionMasiva
        usuarios={usuarios ?? []}
        esAdmin={perfil.rol === "admin"}
        archivados={verArchivados}
        hayProcesos={procesos.length > 0}
      >
        {procesos.length === 0 ? (
          <div className="rounded-lg border border-dashed p-10 text-center">
            {hayFiltros ? (
              <>
                <p className="font-medium">
                  {verArchivados && !q ? "No hay procesos archivados." : "Ningún proceso coincide con la búsqueda."}
                </p>
                <Link href="/app/procesos" className="mt-2 inline-block text-sm text-primary underline-offset-4 hover:underline">
                  {verArchivados ? "Ver procesos activos" : "Quitar filtros"}
                </Link>
              </>
            ) : (
              <>
                <p className="font-medium">Aún no tienes procesos registrados.</p>
                <p className="mt-1 text-sm text-muted-foreground">Registra uno con su radicado o súbelos todos en un Excel.</p>
                <Button asChild className="mt-4">
                  <Link href="/app/procesos/nuevo">Registrar el primero</Link>
                </Button>
              </>
            )}
          </div>
        ) : (
          <>
            {/* Celular: tarjetas */}
            <ul className="grid grid-cols-1 gap-2 md:hidden">
              {procesos.map((p) => (
                <li key={p.id} className="flex items-start gap-2">
                  <input
                    type="checkbox"
                    name="ids"
                    value={p.id}
                    className="mt-4 size-4 shrink-0 accent-primary"
                    aria-label={`Seleccionar ${p.alias || radicadoLegible(p.radicado)}`}
                  />
                  <Link
                    href={`/app/procesos/${p.id}`}
                    className="block min-w-0 flex-1 rounded-lg border p-3 transition-colors hover:bg-accent"
                  >
                    <CargandoEnlace />
                    <div className="flex items-start justify-between gap-2">
                      <p className="line-clamp-2 min-w-0 font-medium break-words" data-prueba="titulo-lista">
                        {p.alias || titulo(p.despacho) || (p.estado_consulta === "no_encontrado" ? "Radicado sin datos en la Rama" : "Proceso por consultar")}
                      </p>
                      <EstadoProceso estado={p.estado_consulta} />
                    </div>
                    <p className="mt-1 font-mono text-xs text-muted-foreground">{radicadoLegible(p.radicado)}</p>
                    {resumenPartes(p.partes) && (
                      <p className="mt-1 line-clamp-2 text-xs break-words" data-prueba="partes-lista" title={resumenPartes(p.partes)}>
                        {resumenPartes(p.partes)}
                      </p>
                    )}
                    <div className="mt-2 flex justify-between text-xs text-muted-foreground">
                      <span className="truncate">{p.responsable?.nombre ?? "Sin responsable"}</span>
                      <span>Últ. actuación: {haceCuanto(p.fecha_ultima_actuacion)}</span>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>

            {/* Computador: tabla */}
            <div className="hidden overflow-x-auto rounded-lg border md:block">
              <table className="w-full text-sm">
                <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
                  <tr>
                    <th className="w-8 px-3 py-2">
                      <span className="sr-only">Seleccionar</span>
                    </th>
                    <th className="px-3 py-2 font-medium">Proceso</th>
                    <th className="hidden px-3 py-2 font-medium xl:table-cell">Despacho</th>
                    <th className="px-3 py-2 font-medium">Responsable</th>
                    <th className="px-3 py-2 font-medium">Última actuación</th>
                    <th className="px-3 py-2 font-medium">Estado</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {procesos.map((p) => (
                    <FilaProceso key={p.id}>
                      <td className="px-3 py-2" data-sin-abrir>
                        <input
                          type="checkbox"
                          name="ids"
                          value={p.id}
                          className="size-4 accent-primary"
                          aria-label={`Seleccionar ${p.alias || radicadoLegible(p.radicado)}`}
                        />
                      </td>
                      <td className="min-w-64 px-3 py-2">
                        <Link href={`/app/procesos/${p.id}`} className="font-medium whitespace-nowrap hover:underline" data-enlace-fila>
                          <CargandoEnlace />
                          {p.alias ?? radicadoLegible(p.radicado)}
                        </Link>
                        {p.alias && <p className="font-mono text-xs text-muted-foreground">{radicadoLegible(p.radicado)}</p>}
                        {resumenPartes(p.partes) && (
                          <p className="line-clamp-2 max-w-sm text-xs break-words text-muted-foreground" data-prueba="partes-lista" title={resumenPartes(p.partes)}>
                            {resumenPartes(p.partes)}
                          </p>
                        )}
                        {/* En pantallas medianas el despacho va aquí (sin su columna) para que las partes tengan espacio */}
                        {p.despacho && <p className="line-clamp-1 max-w-sm text-xs text-muted-foreground xl:hidden">{titulo(p.despacho)}</p>}
                      </td>
                      <td className="hidden max-w-xs px-3 py-2 text-muted-foreground xl:table-cell">
                        <span className="line-clamp-2">{titulo(p.despacho) || "—"}</span>
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap">{p.responsable?.nombre ?? <span className="text-muted-foreground">—</span>}</td>
                      <td className="px-3 py-2 whitespace-nowrap">{haceCuanto(p.fecha_ultima_actuacion)}</td>
                      <td className="px-3 py-2">
                        <EstadoProceso estado={p.estado_consulta} />
                      </td>
                    </FilaProceso>
                  ))}
                </tbody>
              </table>
            </div>

            {total > POR_PAGINA && (
              <nav className="mt-4 flex items-center justify-between text-sm" aria-label="Páginas">
                <span className="text-muted-foreground">
                  Página {pagina} de {Math.ceil(total / POR_PAGINA)}
                </span>
                <div className="flex gap-2">
                  {pagina > 1 && (
                    <Button variant="outline" size="sm" asChild>
                      <Link href={enlacePagina(pagina - 1)}>Anterior</Link>
                    </Button>
                  )}
                  {pagina * POR_PAGINA < total && (
                    <Button variant="outline" size="sm" asChild>
                      <Link href={enlacePagina(pagina + 1)}>Siguiente</Link>
                    </Button>
                  )}
                </div>
              </nav>
            )}
          </>
        )}
      </SeleccionMasiva>
    </>
  );
}
