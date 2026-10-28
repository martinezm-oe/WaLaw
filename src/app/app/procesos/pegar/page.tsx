import type { Metadata } from "next";
import Link from "next/link";

import { Encabezado } from "@/components/app/encabezado";
import { obtenerSesion } from "@/lib/sesion";
import { createClient } from "@/lib/supabase/server";

import { AsistentePegar } from "./asistente";

export const metadata: Metadata = { title: "Pegar radicados" };

export default async function PegarRadicadosPage() {
  const { perfil } = await obtenerSesion();
  const supabase = await createClient();
  const { data: usuarios } = await supabase.from("usuarios").select("id, nombre").order("nombre");

  return (
    <>
      <Link href="/app/procesos/nuevo" className="mb-2 inline-block text-sm text-muted-foreground hover:underline">
        ← Registrar procesos
      </Link>
      <Encabezado
        titulo="Pegar radicados"
        descripcion="Copia los radicados desde Excel, Word, un correo o WhatsApp y pégalos aquí. Walaw los revisa, los registra y los busca en la Rama Judicial."
      />
      <AsistentePegar usuarios={(usuarios ?? []) as { id: string; nombre: string }[]} yo={perfil.id} />
    </>
  );
}
