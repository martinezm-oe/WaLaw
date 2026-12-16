import { Plus, Search } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { Encabezado } from "@/components/app/encabezado";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import type { Cliente } from "@/lib/db/tipos";
import { obtenerSesion } from "@/lib/sesion";
import { todasLasFilas } from "@/lib/supabase/paginar";
import { createClient } from "@/lib/supabase/server";

import { FormularioCliente } from "./formularios";

export const metadata: Metadata = { title: "Clientes" };

export default async function ClientesPage({ searchParams }: { searchParams: Promise<{ q?: string; nuevo?: string }> }) {
  const { q, nuevo } = await searchParams;
  await obtenerSesion();
  const supabase = await createClient();
  const busqueda = (q ?? "").trim().replace(/[%,()]/g, " ").slice(0, 80);
  let consulta = supabase.from("clientes").select("*").order("nombre").limit(300);
  if (busqueda) consulta = consulta.or(`nombre.ilike.%${busqueda}%,documento.ilike.%${busqueda}%`);
  const [{ data: clientes }, { data: procesos }] = await Promise.all([
    consulta,
    todasLasFilas((d, h) => supabase.from("procesos").select("cliente_id").not("cliente_id", "is", null).eq("archivado", false).order("id").range(d, h)),
  ]);
  const cuantos = new Map<string, number>();
  for (const p of procesos as { cliente_id: string }[]) cuantos.set(p.cliente_id, (cuantos.get(p.cliente_id) ?? 0) + 1);
  const lista = (clientes ?? []) as Cliente[];

  return (
    <>
      <Encabezado titulo="Clientes" descripcion="Las personas y empresas que representa tu bufete, con sus procesos." />

      <div className="mb-4 flex flex-col gap-3 sm:flex-row">
        <form className="relative flex-1" role="search">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input name="q" defaultValue={q ?? ""} placeholder="Buscar por nombre o cédula" aria-label="Buscar clientes" className="pl-9" />
        </form>
        <Link href={nuevo ? "/app/clientes" : "/app/clientes?nuevo=1"} className="inline-flex h-10 items-center justify-center gap-2 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground">
          <Plus className="size-4" aria-hidden /> Nuevo cliente
        </Link>
      </div>

      {nuevo && (
        <Card className="mb-6 max-w-2xl">
          <CardHeader>
            <CardTitle>Nuevo cliente</CardTitle>
          </CardHeader>
          <CardContent>
            <FormularioCliente />
          </CardContent>
        </Card>
      )}

      {lista.length === 0 ? (
        <div className="rounded-lg border border-dashed p-10 text-center text-sm text-muted-foreground">
          {busqueda ? "Ningún cliente coincide con la búsqueda." : "Aún no tienes clientes. Crea el primero y liga sus procesos."}
        </div>
      ) : (
        <ul className="divide-y rounded-lg border [&>*]:min-w-0">
          {lista.map((c) => (
            <li key={c.id}>
              <Link href={`/app/clientes/${c.id}`} className="flex items-center justify-between gap-3 p-3 hover:bg-accent">
                <div className="min-w-0">
                  <p className="truncate font-medium">{c.nombre}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {[c.documento && `CC/NIT ${c.documento}`, c.telefono, c.email].filter(Boolean).join(" · ") || "Sin datos de contacto"}
                  </p>
                </div>
                <span className="shrink-0 text-xs text-muted-foreground">
                  {cuantos.get(c.id) ?? 0} {(cuantos.get(c.id) ?? 0) === 1 ? "proceso" : "procesos"}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
