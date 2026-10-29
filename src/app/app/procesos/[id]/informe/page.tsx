import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import type { Actuacion, Proceso } from "@/lib/db/tipos";
import { advertenciaRevision } from "@/lib/compartir";
import { fechaCorta, fechaHoraConAnio, radicadoLegible, separarPartes, titulo } from "@/lib/formato";
import { obtenerSesion } from "@/lib/sesion";
import { fechaBogota } from "@/lib/suscripcion";
import { createClient } from "@/lib/supabase/server";

import { BotonImprimir } from "./imprimir";

export const metadata: Metadata = { title: "Informe del proceso" };

type Nota = { id: string; texto: string; creada_en: string; autor: { nombre: string } | null };

/**
 * Informe del proceso para imprimir o guardar como PDF (desde el navegador, sin librerías).
 * Por defecto es "para el cliente": sin nombre interno ni notas. Con ?internas=1 los incluye.
 */
export default async function InformeProcesoPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ internas?: string }>;
}) {
  const [{ id }, { internas }] = await Promise.all([params, searchParams]);
  const { organizacion } = await obtenerSesion();
  const conInternas = internas === "1";
  const supabase = await createClient();
  const [{ data: proceso }, { data: actuaciones }, { data: notas }] = await Promise.all([
    supabase.from("procesos").select("*").eq("id", id).maybeSingle(),
    supabase
      .from("actuaciones")
      .select("*")
      .eq("proceso_id", id)
      .order("fecha", { ascending: false, nullsFirst: false })
      .order("creada_en", { ascending: false })
      .limit(600),
    conInternas
      ? supabase.from("notas").select("id, texto, creada_en, autor:usuarios(nombre)").eq("proceso_id", id).order("creada_en", { ascending: false })
      : Promise.resolve({ data: [] }),
  ]);
  if (!proceso) notFound();
  const p = proceso as Proceso;
  const lista = (actuaciones ?? []) as Actuacion[];
  const partes = separarPartes(p.partes);
  const listaNotas = (notas ?? []) as unknown as Nota[];
  const hoy = fechaBogota();
  const terminos = lista.filter(
    (a) => a.fecha_inicio_termino && a.fecha_fin_termino && a.fecha_inicio_termino !== a.fecha_fin_termino && a.fecha_fin_termino >= hoy
  );
  const dato = (etiqueta: string, valor: string | null | undefined) =>
    valor ? (
      <div className="grid grid-cols-[9rem_1fr] gap-2 py-1">
        <dt className="text-muted-foreground">{etiqueta}</dt>
        <dd className="break-words">{valor}</dd>
      </div>
    ) : null;

  const advertencia = advertenciaRevision(p.estado_consulta, p.ultima_consulta);

  return (
    <article className="mx-auto max-w-3xl text-sm print:max-w-none print:text-[11pt]">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link href={`/app/procesos/${p.id}`} className="text-muted-foreground hover:underline">
          ← Volver al proceso
        </Link>
        <div className="flex flex-wrap items-center gap-3">
          <Link href={conInternas ? `?` : `?internas=1`} className="text-primary underline-offset-4 hover:underline">
            {conInternas ? "Quitar nombre interno y notas" : "Incluir nombre interno y notas"}
          </Link>
          <BotonImprimir />
        </div>
      </div>

      <header className="border-b pb-4">
        <p className="text-xs tracking-wide text-muted-foreground uppercase">
          {organizacion.nombre} · Informe del proceso · {fechaCorta(hoy)}
        </p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight">
          {partes.length > 0 ? partes.slice(0, 2).map((x) => x.nombre).join(" contra ") : titulo(p.despacho) || "Proceso"}
        </h1>
        <p className="mt-1 font-mono">{radicadoLegible(p.radicado)}</p>
        {conInternas && p.alias && <p className="mt-1 text-muted-foreground">Nombre interno: {p.alias}</p>}
      </header>

      {advertencia && (
        <p role="note" className="mt-4 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-amber-900 print:border-black print:bg-transparent print:text-black">
          <strong>Atención:</strong> {advertencia}
        </p>
      )}

      <section className="mt-6 break-inside-avoid">
        <h2 className="mb-2 text-base font-semibold">Datos del proceso</h2>
        <dl>
          {dato("Despacho", titulo(p.despacho))}
          {dato("Departamento", titulo(p.departamento))}
          {dato("Juez / ponente", titulo(p.ponente))}
          {dato("Tipo", p.tipo)}
          {dato("Clase", titulo(p.clase))}
          {dato("Subclase", titulo(p.subclase))}
          {dato("Última actuación", p.fecha_ultima_actuacion ? fechaCorta(p.fecha_ultima_actuacion) : null)}
          {dato(p.estado_consulta === "ok" ? "Revisado" : "Último intento", p.ultima_consulta ? fechaHoraConAnio(p.ultima_consulta) : null)}
        </dl>
      </section>

      {partes.length > 0 && (
        <section className="mt-6 break-inside-avoid">
          <h2 className="mb-2 text-base font-semibold">Partes</h2>
          <dl>
            {partes.map((x, i) => (
              <div key={i} className="grid grid-cols-[9rem_1fr] gap-2 py-1">
                <dt className="text-muted-foreground">{x.rol}</dt>
                <dd className="break-words">{x.nombre}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}

      {terminos.length > 0 && (
        <section className="mt-6 break-inside-avoid">
          <h2 className="mb-2 text-base font-semibold">Términos en curso</h2>
          <ul className="grid gap-1">
            {terminos.map((a) => (
              <li key={a.id}>
                {a.actuacion}: del {fechaCorta(a.fecha_inicio_termino)} al <strong>{fechaCorta(a.fecha_fin_termino)}</strong>
              </li>
            ))}
          </ul>
          <p className="mt-1 text-xs text-muted-foreground">Fechas publicadas por el despacho; verifícalas en el expediente.</p>
        </section>
      )}

      <section className="mt-6">
        <h2 className="mb-2 text-base font-semibold">Actuaciones ({lista.length})</h2>
        {lista.length === 0 ? (
          <p className="text-muted-foreground">El despacho no ha registrado actuaciones en la Consulta de Procesos.</p>
        ) : (
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b">
                <th className="w-28 py-1 pr-3 font-medium">Fecha</th>
                <th className="py-1 font-medium">Actuación</th>
              </tr>
            </thead>
            <tbody>
              {lista.map((a) => (
                <tr key={a.id} className="break-inside-avoid border-b align-top">
                  <td className="py-1.5 pr-3 whitespace-nowrap">{fechaCorta(a.fecha)}</td>
                  <td className="py-1.5">
                    <p className="font-medium">{a.actuacion}</p>
                    {a.anotacion && <p className="text-muted-foreground print:text-black">{a.anotacion}</p>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {p.historial_incompleto && (
          <p className="mt-2 text-xs text-muted-foreground">Proceso con historial muy largo: se incluyen las 600 actuaciones más recientes.</p>
        )}
      </section>

      {conInternas && listaNotas.length > 0 && (
        <section className="mt-6">
          <h2 className="mb-2 text-base font-semibold">Notas internas del bufete</h2>
          <ul className="grid gap-2">
            {listaNotas.map((n) => (
              <li key={n.id} className="break-inside-avoid">
                <p className="text-xs text-muted-foreground">
                  {fechaHoraConAnio(n.creada_en)}
                  {n.autor ? ` · ${n.autor.nombre}` : ""}
                </p>
                <p className="whitespace-pre-line">{n.texto}</p>
              </li>
            ))}
          </ul>
        </section>
      )}

      <footer className="mt-8 border-t pt-3 text-xs text-muted-foreground">
        Fuente: Consulta de Procesos de la Rama Judicial
        {p.estado_consulta === "ok" && p.ultima_consulta ? ` (revisada por Walaw: ${fechaHoraConAnio(p.ultima_consulta)})` : ""}. Este informe no
        reemplaza la revisión del expediente.
      </footer>
    </article>
  );
}
