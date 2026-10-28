import type { Metadata } from "next";
import Link from "next/link";

import { Encabezado } from "@/components/app/encabezado";
import { obtenerSesion } from "@/lib/sesion";
import { createClient } from "@/lib/supabase/server";

import { Verificador } from "./verificador";

export const metadata: Metadata = { title: "¿Cuáles me faltan?" };

export default async function VerificarPage() {
  const { perfil } = await obtenerSesion();
  const supabase = await createClient();
  const { data: usuarios } = await supabase.from("usuarios").select("id, nombre").order("nombre");

  return (
    <>
      <Link href="/app/procesos" className="mb-2 inline-block text-sm text-muted-foreground hover:underline">
        ← Procesos
      </Link>
      <Encabezado
        titulo="¿Cuáles me faltan?"
        descripcion="Pega la lista de radicados de tu bufete (por ejemplo, la del juzgado o la de tu Excel de control) y Walaw te dice cuáles ya vigila y cuáles no. No registra nada hasta que tú lo decidas."
      />
      <Verificador usuarios={(usuarios ?? []) as { id: string; nombre: string }[]} yo={perfil.id} />
    </>
  );
}
