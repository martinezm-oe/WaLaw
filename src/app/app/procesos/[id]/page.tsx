import { Archive, ArchiveRestore, ExternalLink, FileText, Trash2 } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { CargandoEnlace } from "@/components/app/cargando-enlace";
import { EstadoProceso } from "@/components/app/estado-proceso";
import { ListaAgenda, SELECT_EVENTO, type EventoConDatos } from "@/components/app/lista-agenda";
import { SubirAlInicio } from "@/components/app/subir-al-inicio";
import { Alerta } from "@/components/ui/alerta";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { inicioDesdeFormulario } from "@/lib/agenda";
import type { Actuacion, Nota, Proceso, ProcesoFuente } from "@/lib/db/tipos";
import { fechaCorta, fechaHora, haceCuanto, radicadoLegible, separarPartes, titulo } from "@/lib/formato";
import { mensajeLimite } from "@/lib/cupos";
import { obtenerSesion, organizacionActiva } from "@/lib/sesion";
import { fechaBogota } from "@/lib/suscripcion";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

import {
  agregarNota,
  archivarProceso,
  borrarNota,
  cambiarFuente,
  consultarAhora,
  eliminarProceso,
  guardarDatosProceso,
} from "../acciones";
import { CompartirCliente } from "@/components/app/compartir-cliente";
import { mensajeParaCliente } from "@/lib/compartir";
import { BotonConfirmar, BotonConsultar, BotonEnviar, InterruptorFuente, MarcarLeidos } from "./cliente";
import { DocumentosActuacion } from "./documentos";

export const metadata: Metadata = { title: "Proceso" };
// "Consultar ahora" y activar una fuente consultan en vivo a la Rama Judicial
export const maxDuration = 60;

const FUENTES = { cpnu: "Rama Judicial (CPNU)", samai: "SAMAI (Consejo de Estado)" };

function mesDe(fecha: string | null) {
  if (!fecha) return "Sin fecha";
  const t = new Date(fecha + "T12:00:00Z").toLocaleDateString("es-CO", { month: "long", year: "numeric", timeZone: "America/Bogota" });
  return t.charAt(0).toUpperCase() + t.slice(1);
}

export default async function ProcesoPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ nuevo?: string; todas?: string; limite?: string }>;
}) {
  const [{ id }, { nuevo, todas, limite }] = await Promise.all([params, searchParams]);
  const { perfil, organizacion } = await obtenerSesion();
  const activa = organizacionActiva(organizacion);
  const supabase = await createClient();

  const [{ data: proceso }, { data: actuaciones }, { data: notas }, { data: usuarios }, { data: clientes }, { data: agenda }, { data: avisos }, { data: fuentesExtra }] = await Promise.all([
    supabase.from("procesos").select("*").eq("id", id).maybeSingle(),
    supabase
      .from("actuaciones")
      .select("*")
      .eq("proceso_id", id)
      .order("fecha", { ascending: false, nullsFirst: false })
      .order("creada_en", { ascending: false })
      .limit(600),
    supabase.from("notas").select("*, autor:usuarios(nombre)").eq("proceso_id", id).order("creada_en", { ascending: false }),
    supabase.from("usuarios").select("id, nombre").order("nombre"),
    supabase.from("clientes").select("id, nombre").order("nombre").limit(1000),
    supabase.from("eventos").select(SELECT_EVENTO).eq("proceso_id", id).gte("inicio", inicioDesdeFormulario(fechaBogota(), null)!).order("inicio").limit(20),
    supabase.from("notificaciones").select("actuacion_id").eq("proceso_id", id).eq("usuario_id", perfil.id).eq("leida", false),
    supabase.from("proceso_fuentes").select("*").eq("proceso_id", id),
  ]);
  if (!proceso) notFound();
  const p = proceso as Proceso;
  const lista = (actuaciones ?? []) as Actuacion[];
  const sinLeer = new Set((avisos ?? []).map((a) => a.actuacion_id));
  const hace7dias = Date.now() - 7 * 86_400_000;
  const esNueva = (a: Actuacion) => sinLeer.has(a.id) || (a.es_nueva && new Date(a.creada_en).getTime() > hace7dias);
  const nuevas = lista.filter(esNueva).length;
  const partes = separarPartes(p.partes);
  const publicaciones = ((fuentesExtra ?? []) as ProcesoFuente[]).find((f) => f.fuente === "publicaciones");

  // Se muestran las 40 más recientes (y todas las nuevas); el resto con "Ver todas"
  const LIMITE = 40;
  const visibles = todas ? lista : lista.filter((a, i) => i < LIMITE || esNueva(a));
  const ocultas = lista.length - visibles.length;

  // Agrupar por mes
  const grupos: { mes: string; items: Actuacion[] }[] = [];
  for (const a of visibles) {
    const mes = mesDe(a.fecha);
    if (grupos.at(-1)?.mes !== mes) grupos.push({ mes, items: [] });
    grupos.at(-1)!.items.push(a);
  }

  return (
    <>
      {sinLeer.size > 0 && <MarcarLeidos procesoId={p.id} />}
      {(nuevo || limite) && <SubirAlInicio />}
      <Link href="/app/procesos" className="mb-2 inline-block text-sm text-muted-foreground hover:underline">
        ← Procesos
      </Link>

      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight">{p.alias || titulo(p.despacho) || (p.estado_consulta === "no_encontrado" ? "Radicado sin datos en la Rama" : "Proceso por consultar")}</h1>
          <p className="mt-1 font-mono text-sm text-muted-foreground select-all">{radicadoLegible(p.radicado)}</p>
          {p.alias && p.despacho && <p className="mt-1 text-sm text-muted-foreground">{titulo(p.despacho)}</p>}
          {partes.length > 0 && (
            <p className="mt-1 text-sm" data-prueba="partes-resumen">
              {partes.slice(0, 2).map((pt, i) => (
                <span key={i}>
                  {i > 0 && <span className="text-muted-foreground"> contra </span>}
                  <span className="break-words font-medium">{pt.nombre}</span>
                </span>
              ))}
              {partes.length > 2 && <span className="text-muted-foreground"> y {partes.length - 2} más</span>}
            </p>
          )}
          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <EstadoProceso estado={p.estado_consulta} />
            {p.archivado && <span className="rounded-full bg-secondary px-2 py-0.5 font-medium">Archivado</span>}
            <span>Consultado {fechaHora(p.ultima_consulta)}</span>
          </div>
        </div>
        <div className="flex flex-col gap-2 sm:items-end">
          {activa && (
            <form action={consultarAhora}>
              <input type="hidden" name="id" value={p.id} />
              <BotonConsultar />
            </form>
          )}
          {p.estado_consulta !== "pendiente" && p.estado_consulta !== "no_encontrado" && (
            <CompartirCliente mensaje={mensajeParaCliente(p, lista, p.ultima_consulta)} />
          )}
          {p.estado_consulta !== "pendiente" && p.estado_consulta !== "no_encontrado" && (
            <Button variant="outline" asChild>
              <Link href={`/app/procesos/${p.id}/informe`}>
                <CargandoEnlace />
                <FileText aria-hidden /> Informe (imprimir o PDF)
              </Link>
            </Button>
          )}
        </div>
      </div>

      {limite && p.archivado && (
        <Alerta tipo="info" className="mb-4">
          No se pudo reactivar: {mensajeLimite(organizacion, "procesos")}
        </Alerta>
      )}
      {nuevo && p.estado_consulta === "ok" && (
        <Alerta tipo="exito" className="mb-4">
          Proceso registrado. Encontramos {lista.length} actuaciones. Desde ahora Walaw lo revisa cada madrugada y cada tarde.
        </Alerta>
      )}
      {p.estado_consulta === "error" && (
        <Alerta tipo="error" className="mb-4">
          <strong>No consultado.</strong> {p.error_consulta} Walaw lo reintentará automáticamente
          {p.intentos_fallidos > 1 ? ` (lleva ${p.intentos_fallidos} intentos)` : ""}.
        </Alerta>
      )}
      {p.estado_consulta === "no_encontrado" && (
        <Alerta tipo="info" className="mb-4">
          La fuente no tiene un proceso con este radicado. Revisa los 23 dígitos y la fuente; algunos despachos no publican en
          la Consulta Nacional Unificada. Walaw lo vuelve a buscar en cada revisión (sirve para procesos recién repartidos);
          si el radicado está mal, elimínalo y regístralo de nuevo.
        </Alerta>
      )}
      {p.es_privado && (
        <Alerta tipo="info" className="mb-4">
          La Rama Judicial marca este proceso como <strong>privado</strong>: no publica su detalle ni sus actuaciones.
        </Alerta>
      )}

      {/* En el celular la columna lateral queda debajo de la línea de tiempo: atajos para no tener que bajar todo */}
      <nav aria-label="Secciones del proceso" className="-mt-2 mb-4 flex flex-wrap gap-2 lg:hidden">
        {[
          ["#datos", "Datos"],
          ...(partes.length > 0 ? [["#partes", "Partes"]] : []),
          ["#fuentes", "Fuentes"],
          ["#notas", `Notas${(notas ?? []).length ? ` (${(notas ?? []).length})` : ""}`],
        ].map(([href, texto]) => (
          <a key={href} href={href} className="rounded-full border px-3 py-1 text-sm hover:bg-secondary">
            {texto}
          </a>
        ))}
      </nav>

      <div className="grid gap-6 lg:grid-cols-[1fr_340px] [&>*]:min-w-0">
        {/* Línea de tiempo */}
        <section className="min-w-0 lg:order-1" aria-labelledby="titulo-actuaciones">
          <div className="mb-3 flex items-baseline justify-between">
            <h2 id="titulo-actuaciones" className="text-lg font-semibold">
              Actuaciones <span className="text-sm font-normal text-muted-foreground">({lista.length})</span>
            </h2>
            {nuevas > 0 && (
              <span className="text-sm font-medium text-primary">
                {nuevas} {nuevas === 1 ? "nueva" : "nuevas"}
              </span>
            )}
          </div>
          {lista.length === 0 ? (
            <p className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
              {p.estado_consulta === "pendiente" ? "Aún no se ha consultado este proceso." : "Sin actuaciones registradas."}
            </p>
          ) : (
            <div className="grid gap-6 [&>*]:min-w-0">
              {grupos.map((g) => (
                <div key={g.mes}>
                  <h3 className="sticky top-0 z-10 mb-2 bg-background/95 py-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase backdrop-blur">
                    {g.mes}
                  </h3>
                  <ol className="relative ml-2 border-l">
                    {g.items.map((a) => {
                      const nueva = esNueva(a);
                      const termino =
                        a.fecha_inicio_termino && a.fecha_fin_termino && a.fecha_inicio_termino !== a.fecha_fin_termino;
                      return (
                        <li key={a.id} className="relative pb-4 pl-5">
                          <span
                            className={cn(
                              "absolute top-1.5 -left-[5px] size-2.5 rounded-full ring-4 ring-background",
                              nueva ? "bg-primary" : "bg-muted-foreground/40"
                            )}
                            aria-hidden
                          />
                          <div className={cn("rounded-md p-2", nueva && "bg-primary/5 ring-1 ring-primary/20")}>
                            <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                              <time dateTime={a.fecha ?? undefined}>{fechaCorta(a.fecha)}</time>
                              {nueva && (
                                <span className="rounded-full bg-primary px-1.5 text-[10px] font-semibold text-primary-foreground uppercase">
                                  Nueva
                                </span>
                              )}
                              {a.con_documentos && !a.enlace && (
                                <span className="inline-flex items-center gap-1" title="La actuación tiene documentos en la Rama Judicial">
                                  <FileText className="size-3" aria-hidden /> Con documentos
                                </span>
                              )}
                            </p>
                            <p className="mt-0.5 font-medium">{a.actuacion}</p>
                            {a.anotacion && <p className="text-sm text-muted-foreground">{a.anotacion}</p>}
                            {a.enlace && (
                              <a
                                href={a.enlace}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="mt-1 inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
                              >
                                Abrir documento <ExternalLink className="size-3.5" aria-hidden />
                                <span className="sr-only">(se abre en la Rama Judicial, en otra pestaña)</span>
                              </a>
                            )}
                            {a.con_documentos && !a.origen && p.fuente === "cpnu" && a.id_fuente !== null && (
                              <DocumentosActuacion actuacionId={a.id} />
                            )}
                            {termino && (
                              <p className="mt-1 text-xs font-medium text-amber-800 dark:text-amber-300">
                                Término: {fechaCorta(a.fecha_inicio_termino)} → {fechaCorta(a.fecha_fin_termino)} ·{" "}
                                <a href={`/app/terminos/calendario?actuacion=${a.id}`} download className="underline underline-offset-2">
                                  Agregar al calendario
                                </a>
                              </p>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ol>
                </div>
              ))}
              {ocultas > 0 && (
                <Button variant="outline" asChild className="justify-self-start">
                  <Link href={`/app/procesos/${p.id}?todas=1`} scroll={false}>
                    Ver las {ocultas} actuaciones anteriores
                  </Link>
                </Button>
              )}
            </div>
          )}
          {p.historial_incompleto && (
            <p className="mt-4 rounded-md border border-dashed p-3 text-sm text-muted-foreground">
              Este proceso tiene un historial muy largo: al registrarlo, Walaw cargó las 600 actuaciones más recientes. Las más
              antiguas puedes consultarlas en la Consulta de Procesos de la Rama Judicial. Las nuevas siempre aparecen aquí.
            </p>
          )}
        </section>

        {/* Columna lateral */}
        <aside className="grid content-start gap-4 lg:order-2 [&>*]:min-w-0">
          <Card id="datos" className="scroll-mt-4 gap-4 py-4">
            <CardHeader className="px-4">
              <CardTitle className="text-base">Datos del proceso</CardTitle>
            </CardHeader>
            <CardContent className="px-4">
              <dl className="grid gap-3 text-sm">
                {[
                  ["Despacho", titulo(p.despacho)],
                  ["Departamento", titulo(p.departamento)],
                  ["Juez / ponente", titulo(p.ponente)],
                  ["Tipo", p.tipo],
                  ["Clase", titulo(p.clase)],
                  ["Subclase", titulo(p.subclase)],
                  ["Fuente", FUENTES[p.fuente]],
                  ["Última actuación", p.fecha_ultima_actuacion ? `${fechaCorta(p.fecha_ultima_actuacion)} (${haceCuanto(p.fecha_ultima_actuacion)})` : null],
                ]
                  .filter(([, v]) => v)
                  .map(([k, v]) => (
                    <div key={k}>
                      <dt className="text-xs text-muted-foreground">{k}</dt>
                      <dd>{v}</dd>
                    </div>
                  ))}
              </dl>
            </CardContent>
          </Card>

          <Card id="fuentes" className="scroll-mt-4 gap-4 py-4">
            <CardHeader className="px-4">
              <CardTitle className="text-base">
                Fuentes vigiladas
              </CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4 px-4 text-sm">
              <div>
                <p className="font-medium">{FUENTES[p.fuente]}</p>
                <p className="text-xs text-muted-foreground">Fuente principal · siempre activa</p>
              </div>
              <form action={cambiarFuente} className="grid gap-1">
                <input type="hidden" name="id" value={p.id} />
                <input type="hidden" name="fuente" value="publicaciones" />
                <input type="hidden" name="activa" value={publicaciones?.activa ? "0" : "1"} />
                <InterruptorFuente activa={Boolean(publicaciones?.activa)} nombre="Publicaciones procesales" deshabilitado={!activa && !publicaciones?.activa} />
                <p className="text-xs text-muted-foreground">
                  Estados, edictos y traslados que publica el despacho. Walaw busca los documentos con el número de este proceso.
                </p>
                {publicaciones?.activa && publicaciones.estado_consulta === "ok" && (
                  <p className="text-xs text-muted-foreground">Revisada {fechaHora(publicaciones.ultima_consulta)}</p>
                )}
                {publicaciones?.activa && publicaciones.estado_consulta === "pendiente" && (
                  <p className="text-xs text-muted-foreground">Se revisará en la próxima revisión del robot.</p>
                )}
                {publicaciones?.activa && publicaciones.estado_consulta === "error" && (
                  <p className="text-xs text-destructive">
                    No se pudo revisar: {publicaciones.error_consulta} Walaw lo reintenta en la próxima revisión.
                  </p>
                )}
              </form>
            </CardContent>
          </Card>

          {partes.length > 0 && (
            <Card id="partes" className="scroll-mt-4 gap-4 py-4">
              <CardHeader className="px-4">
                <CardTitle className="text-base">Partes</CardTitle>
              </CardHeader>
              <CardContent className="px-4">
                <ul className="grid gap-2 text-sm">
                  {partes.map((pt, i) => (
                    <li key={i}>
                      <span className="text-xs text-muted-foreground">{pt.rol}</span>
                      <p>{pt.nombre}</p>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          )}

          <Card className="gap-4 py-4">
            <CardHeader className="px-4">
              <CardTitle className="text-base">En el bufete</CardTitle>
            </CardHeader>
            <CardContent className="px-4">
              <form action={guardarDatosProceso} className="grid gap-3 [&>*]:min-w-0">
                <input type="hidden" name="id" value={p.id} />
                <div className="grid gap-1.5">
                  <Label htmlFor="alias">Alias</Label>
                  <Input id="alias" name="alias" defaultValue={p.alias ?? ""} maxLength={120} placeholder="Nombre corto" />
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="responsable">Responsable</Label>
                  <select id="responsable" name="responsable" defaultValue={p.responsable_id ?? ""} className="h-10 w-full min-w-0 rounded-md border bg-transparent px-3 text-sm">
                    <option value="">Sin responsable</option>
                    {(usuarios ?? []).map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.nombre}
                      </option>
                    ))}
                  </select>
                  <p className="text-xs text-muted-foreground">Recibe los avisos de este proceso.</p>
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="cliente">Cliente</Label>
                  <select id="cliente" name="cliente" defaultValue={p.cliente_id ?? ""} className="h-10 w-full min-w-0 rounded-md border bg-transparent px-3 text-sm">
                    <option value="">Sin cliente</option>
                    {(clientes ?? []).map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nombre}
                      </option>
                    ))}
                  </select>
                  {p.cliente_id ? (
                    <Link href={`/app/clientes/${p.cliente_id}`} className="text-xs font-medium text-primary underline-offset-4 hover:underline">
                      Ver ficha del cliente
                    </Link>
                  ) : (
                    <Link href="/app/clientes?nuevo=1" className="text-xs text-muted-foreground underline-offset-4 hover:underline">
                      Crear un cliente
                    </Link>
                  )}
                </div>
                <BotonEnviar size="sm" variant="secondary" className="justify-self-start">
                  Guardar
                </BotonEnviar>
              </form>
            </CardContent>
          </Card>

          <Card id="agenda" className="scroll-mt-4 gap-4 py-4">
            <CardHeader className="px-4">
              <CardTitle className="text-base">Agenda</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-3 px-4">
              {(agenda ?? []).length === 0 ? (
                <p className="text-sm text-muted-foreground">Sin audiencias ni citas próximas.</p>
              ) : (
                <ListaAgenda eventos={(agenda ?? []) as unknown as EventoConDatos[]} volver={`/app/procesos/${p.id}`} ocultar={["proceso"]} />
              )}
              <Link
                href={`/app/agenda?nuevo=1&proceso=${p.id}${p.cliente_id ? `&cliente=${p.cliente_id}` : ""}`}
                className="text-sm font-medium text-primary underline-offset-4 hover:underline"
              >
                Agendar audiencia o cita
              </Link>
            </CardContent>
          </Card>

          <Card id="notas" className="scroll-mt-4 gap-4 py-4">
            <CardHeader className="px-4">
              <CardTitle className="text-base">Notas internas</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-3 px-4">
              <form action={agregarNota} className="grid gap-2">
                <input type="hidden" name="id" value={p.id} />
                <textarea
                  name="texto"
                  required
                  rows={3}
                  maxLength={4000}
                  placeholder="Solo las ve tu bufete. Ej.: llamar al cliente el lunes."
                  className="rounded-md border bg-transparent px-3 py-2 text-sm outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
                  aria-label="Nueva nota"
                />
                <BotonEnviar size="sm" className="justify-self-start">
                  Agregar nota
                </BotonEnviar>
              </form>
              <ul className="grid gap-2">
                {((notas ?? []) as (Nota & { autor: { nombre: string } | null })[]).map((n) => (
                  <li key={n.id} className="rounded-md bg-muted/50 p-2 text-sm">
                    <p className="whitespace-pre-wrap">{n.texto}</p>
                    <div className="mt-1 flex items-center justify-between text-xs text-muted-foreground">
                      <span>
                        {n.autor?.nombre ?? "Alguien"} · {fechaHora(n.creada_en)}
                      </span>
                      {(n.autor_id === perfil.id || perfil.rol === "admin") && (
                        <form action={borrarNota}>
                          <input type="hidden" name="id" value={p.id} />
                          <input type="hidden" name="nota" value={n.id} />
                          <button className="hover:text-destructive" aria-label="Borrar nota">
                            Borrar
                          </button>
                        </form>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>

          <div className="flex flex-wrap gap-2">
            <form action={archivarProceso}>
              <input type="hidden" name="id" value={p.id} />
              <input type="hidden" name="archivar" value={p.archivado ? "0" : "1"} />
              <Button variant="outline" size="sm">
                {p.archivado ? <ArchiveRestore aria-hidden /> : <Archive aria-hidden />}
                {p.archivado ? "Reactivar vigilancia" : "Archivar"}
              </Button>
            </form>
            {perfil.rol === "admin" && (
              <form action={eliminarProceso}>
                <input type="hidden" name="id" value={p.id} />
                <BotonConfirmar
                  mensaje="¿Eliminar este proceso con todas sus actuaciones y notas? No se puede deshacer."
                  variant="ghost"
                  size="sm"
                  className="text-destructive"
                >
                  <Trash2 aria-hidden /> Eliminar
                </BotonConfirmar>
              </form>
            )}
          </div>
          <p className="text-xs text-muted-foreground">Archivar detiene la vigilancia diaria sin borrar el historial.</p>
        </aside>
      </div>
    </>
  );
}
