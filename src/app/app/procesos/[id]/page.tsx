import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { Encabezado } from "@/components/app/encabezado";
import { EstadoProceso } from "@/components/app/estado-proceso";
import { Alerta } from "@/components/ui/alerta";
import { Button } from "@/components/ui/button";
import type { Actuacion, Proceso } from "@/lib/db/tipos";
import { fechaCorta, fechaHora, radicadoLegible, titulo } from "@/lib/formato";
import { obtenerSesion } from "@/lib/sesion";
import { createClient } from "@/lib/supabase/server";

import { consultarAhora } from "../acciones";

export const metadata: Metadata = { title: "Proceso" };

export default async function ProcesoPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ nuevo?: string }>;
}) {
  const [{ id }, { nuevo }] = await Promise.all([params, searchParams]);
  await obtenerSesion();
  const supabase = await createClient();
  const [{ data: proceso }, { data: actuaciones }] = await Promise.all([
    supabase.from("procesos").select("*").eq("id", id).maybeSingle(),
    supabase.from("actuaciones").select("*").eq("proceso_id", id).order("fecha", { ascending: false }).limit(300),
  ]);
  if (!proceso) notFound();
  const p = proceso as Proceso;

  return (
    <>
      <Link href="/app/procesos" className="mb-2 inline-block text-sm text-muted-foreground hover:underline">
        ← Procesos
      </Link>
      <Encabezado titulo={p.alias || titulo(p.despacho) || "Proceso"} descripcion={radicadoLegible(p.radicado)}>
        <form action={consultarAhora}>
          <input type="hidden" name="id" value={p.id} />
          <Button variant="outline">Consultar ahora</Button>
        </form>
      </Encabezado>

      {nuevo && p.estado_consulta === "ok" && (
        <Alerta tipo="exito" className="mb-4">
          Proceso registrado. Encontramos {actuaciones?.length ?? 0} actuaciones en la Rama Judicial.
        </Alerta>
      )}
      {p.estado_consulta === "error" && (
        <Alerta tipo="error" className="mb-4">
          No se pudo consultar: {p.error_consulta}. Walaw lo reintentará automáticamente.
        </Alerta>
      )}
      {p.estado_consulta === "no_encontrado" && (
        <Alerta tipo="info" className="mb-4">
          La fuente no tiene un proceso con este radicado. Revisa que los 23 dígitos y la fuente estén bien.
        </Alerta>
      )}

      <div className="mb-6 flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
        <EstadoProceso estado={p.estado_consulta} />
        <span>Consultado: {fechaHora(p.ultima_consulta)}</span>
      </div>

      <h2 className="mb-3 text-lg font-semibold">Actuaciones</h2>
      <ul className="divide-y rounded-lg border">
        {((actuaciones ?? []) as Actuacion[]).map((a) => (
          <li key={a.id} className="p-3">
            <p className="text-xs text-muted-foreground">{fechaCorta(a.fecha)}</p>
            <p className="font-medium">{a.actuacion}</p>
            {a.anotacion && <p className="text-sm text-muted-foreground">{a.anotacion}</p>}
          </li>
        ))}
        {(actuaciones?.length ?? 0) === 0 && <li className="p-6 text-center text-sm text-muted-foreground">Sin actuaciones todavía.</li>}
      </ul>
    </>
  );
}
