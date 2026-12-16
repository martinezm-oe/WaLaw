import { ExternalLink, Mail, Phone, Trash2 } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { BotonConfirmar } from "@/app/app/procesos/[id]/cliente";
import { EstadoProceso } from "@/components/app/estado-proceso";
import { ListaAgenda, SELECT_EVENTO, type EventoConDatos } from "@/components/app/lista-agenda";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { Cliente, EstadoConsulta } from "@/lib/db/tipos";
import { inicioDesdeFormulario } from "@/lib/agenda";
import { PORTALES, plantillasCliente } from "@/lib/clientes";
import { fechaCorta, radicadoLegible, resumenPartes, titulo } from "@/lib/formato";
import { obtenerSesion } from "@/lib/sesion";
import { fechaBogota } from "@/lib/suscripcion";
import { createClient } from "@/lib/supabase/server";

import { eliminarCliente, ligarProceso } from "../acciones";
import { FormularioCliente, MensajesCliente } from "../formularios";

export const metadata: Metadata = { title: "Cliente" };

type ProcesoFila = {
  id: string;
  radicado: string;
  alias: string | null;
  despacho: string | null;
  partes: string | null;
  estado_consulta: EstadoConsulta;
  archivado: boolean;
  cliente_id: string | null;
};

export default async function ClientePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { perfil } = await obtenerSesion();
  const supabase = await createClient();
  const [{ data: cliente }, { data: suyos }, { data: libres }, { data: agenda }] = await Promise.all([
    supabase.from("clientes").select("*").eq("id", id).maybeSingle(),
    supabase.from("procesos").select("id, radicado, alias, despacho, partes, estado_consulta, archivado, cliente_id").eq("cliente_id", id).order("radicado"),
    supabase.from("procesos").select("id, radicado, alias, despacho").is("cliente_id", null).eq("archivado", false).order("radicado").limit(500),
    supabase.from("eventos").select(SELECT_EVENTO).eq("cliente_id", id).gte("inicio", inicioDesdeFormulario(fechaBogota(), null)!).order("inicio").limit(20),
  ]);
  if (!cliente) notFound();
  const c = cliente as Cliente;
  const procesos = (suyos ?? []) as ProcesoFila[];

  // Última actuación de cada proceso (para la lista y para el mensaje "cómo van sus procesos")
  const ultimas = new Map<string, { fecha: string | null; actuacion: string }>();
  if (procesos.length) {
    const { data: acts } = await supabase
      .from("actuaciones")
      .select("proceso_id, fecha, actuacion")
      .in("proceso_id", procesos.map((p) => p.id))
      .order("fecha", { ascending: false, nullsFirst: false })
      .limit(500);
    for (const a of acts ?? []) if (!ultimas.has(a.proceso_id)) ultimas.set(a.proceso_id, { fecha: a.fecha, actuacion: a.actuacion });
  }
  const plantillas = plantillasCliente(
    c.nombre,
    procesos.filter((p) => !p.archivado).map((p) => ({ radicado: p.radicado, despacho: p.despacho, partes: p.partes, ultima: ultimas.get(p.id) ?? null }))
  );

  return (
    <>
      <Link href="/app/clientes" className="mb-2 inline-block text-sm text-muted-foreground hover:underline">
        ← Clientes
      </Link>
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight break-words">{c.nombre}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {[c.documento && `CC/NIT ${c.documento}`, c.telefono, c.email].filter(Boolean).join(" · ") || "Sin datos de contacto"}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {c.telefono && (
            <Button variant="outline" asChild>
              <a href={`tel:${c.telefono.replace(/[^\d+]/g, "")}`}>
                <Phone aria-hidden /> Llamar
              </a>
            </Button>
          )}
          {c.email && (
            <Button variant="outline" asChild>
              <a href={`mailto:${c.email}`}>
                <Mail aria-hidden /> Correo
              </a>
            </Button>
          )}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_360px] [&>*]:min-w-0">
        <div className="grid content-start gap-6 [&>*]:min-w-0">
          <Card>
            <CardHeader>
              <CardTitle>Procesos ({procesos.length})</CardTitle>
              <CardDescription>Los procesos de este cliente que vigila Walaw.</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4">
              {procesos.length === 0 ? (
                <p className="text-sm text-muted-foreground">Todavía no tiene procesos ligados.</p>
              ) : (
                <ul className="divide-y rounded-md border [&>*]:min-w-0">
                  {procesos.map((p) => {
                    const u = ultimas.get(p.id);
                    return (
                      <li key={p.id} className="flex items-start justify-between gap-3 p-3">
                        <div className="min-w-0">
                          <Link href={`/app/procesos/${p.id}`} className="font-medium hover:underline">
                            {p.alias || resumenPartes(p.partes) || titulo(p.despacho) || radicadoLegible(p.radicado)}
                          </Link>
                          <p className="text-xs text-muted-foreground tabular-nums">{radicadoLegible(p.radicado)}</p>
                          <p className="mt-1 truncate text-xs text-muted-foreground">
                            {u ? `Última: ${fechaCorta(u.fecha)} — ${u.actuacion}` : "Sin actuaciones registradas"}
                          </p>
                          <div className="mt-1 flex gap-2">
                            <EstadoProceso estado={p.estado_consulta} />
                            {p.archivado && <span className="rounded-full bg-secondary px-2 py-0.5 text-xs">Archivado</span>}
                          </div>
                        </div>
                        <form action={ligarProceso}>
                          <input type="hidden" name="proceso" value={p.id} />
                          <input type="hidden" name="cliente" value="" />
                          <input type="hidden" name="volver" value={`/app/clientes/${c.id}`} />
                          <Button size="sm" variant="ghost" aria-label={`Quitar ${radicadoLegible(p.radicado)} de este cliente`}>
                            Quitar
                          </Button>
                        </form>
                      </li>
                    );
                  })}
                </ul>
              )}
              {(libres ?? []).length > 0 && (
                <form action={ligarProceso} className="flex flex-col gap-2 sm:flex-row">
                  <input type="hidden" name="cliente" value={c.id} />
                  <input type="hidden" name="volver" value={`/app/clientes/${c.id}`} />
                  <label htmlFor="ligar-proceso" className="sr-only">
                    Proceso a ligar
                  </label>
                  <select id="ligar-proceso" name="proceso" required className="h-10 min-w-0 flex-1 rounded-md border bg-transparent px-3 text-sm">
                    {(libres ?? []).map((p) => (
                      <option key={p.id} value={p.id}>
                        {radicadoLegible(p.radicado)} {p.alias ? `· ${p.alias}` : p.despacho ? `· ${titulo(p.despacho)}` : ""}
                      </option>
                    ))}
                  </select>
                  <Button type="submit" variant="secondary">
                    Ligar proceso
                  </Button>
                </form>
              )}
              <Link href="/app/procesos/nuevo" className="text-sm font-medium text-primary underline-offset-4 hover:underline">
                Registrar un proceso nuevo
              </Link>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Agenda</CardTitle>
              <CardDescription>Próximas citas y audiencias de este cliente.</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-3">
              {(agenda ?? []).length === 0 ? (
                <p className="text-sm text-muted-foreground">Nada agendado.</p>
              ) : (
                <ListaAgenda eventos={(agenda ?? []) as unknown as EventoConDatos[]} volver={`/app/clientes/${c.id}`} ocultar={["cliente"]} />
              )}
              <Link href={`/app/agenda?nuevo=1&cliente=${c.id}`} className="text-sm font-medium text-primary underline-offset-4 hover:underline">
                Agendar una cita
              </Link>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Escribirle al cliente</CardTitle>
              <CardDescription>Mensajes listos para editar. No incluyen el nombre interno ni las notas del bufete.</CardDescription>
            </CardHeader>
            <CardContent>
              <MensajesCliente key={plantillas.map((x) => x.texto).join("|")} telefono={c.telefono} plantillas={plantillas} />
            </CardContent>
          </Card>
        </div>

        <aside className="grid content-start gap-6 [&>*]:min-w-0">
          <Card>
            <CardHeader>
              <CardTitle>Datos del cliente</CardTitle>
            </CardHeader>
            <CardContent>
              <FormularioCliente cliente={c} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Consultar en portales oficiales</CardTitle>
              <CardDescription>
                {c.documento ? `Ten a mano la cédula/NIT ${c.documento}.` : "Piden la cédula o el nombre."} Estos portales piden captcha: se
                consultan a mano.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ul className="grid gap-2 text-sm">
                {PORTALES.map((p) => (
                  <li key={p.url}>
                    <a href={p.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 font-medium text-primary underline-offset-4 hover:underline">
                      {p.nombre} <ExternalLink className="size-3.5" aria-hidden />
                    </a>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>

          {perfil.rol === "admin" && (
            <form action={eliminarCliente}>
              <input type="hidden" name="id" value={c.id} />
              <BotonConfirmar
                variant="ghost"
                className="text-red-700 hover:text-red-800"
                mensaje={`¿Eliminar a ${c.nombre}? Sus procesos NO se borran: quedan sin cliente.`}
              >
                <Trash2 aria-hidden /> Eliminar cliente
              </BotonConfirmar>
            </form>
          )}
        </aside>
      </div>
    </>
  );
}
