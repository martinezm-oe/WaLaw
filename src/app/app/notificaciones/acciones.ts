"use server";

import { revalidatePath } from "next/cache";

import { obtenerSesion } from "@/lib/sesion";
import { createClient } from "@/lib/supabase/server";

export async function marcarTodasLeidas() {
  const { perfil } = await obtenerSesion();
  const supabase = await createClient();
  await supabase.from("notificaciones").update({ leida: true }).eq("usuario_id", perfil.id).eq("leida", false);
  revalidatePath("/app", "layout");
}
