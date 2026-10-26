"use server";

import { revalidatePath } from "next/cache";

import { obtenerSesion } from "@/lib/sesion";
import { createClient } from "@/lib/supabase/server";

export type EstadoAjustes = { error?: string; mensaje?: string } | null;

export async function guardarPerfil(_: EstadoAjustes, form: FormData): Promise<EstadoAjustes> {
  const { perfil } = await obtenerSesion();
  const nombre = String(form.get("nombre") ?? "").trim();
  if (nombre.length < 2) return { error: "Escribe tu nombre." };
  const supabase = await createClient();
  const { error } = await supabase
    .from("usuarios")
    .update({ nombre, recibir_correos: form.get("recibir_correos") === "on" })
    .eq("id", perfil.id);
  if (error) return { error: "No se pudo guardar." };
  revalidatePath("/app", "layout");
  return { mensaje: "Cambios guardados." };
}

export async function guardarBufete(_: EstadoAjustes, form: FormData): Promise<EstadoAjustes> {
  const { perfil, organizacion } = await obtenerSesion();
  if (perfil.rol !== "admin") return { error: "Solo el administrador puede cambiar el nombre del bufete." };
  const nombre = String(form.get("bufete") ?? "").trim();
  if (nombre.length < 2) return { error: "Escribe el nombre del bufete." };
  const supabase = await createClient();
  const { error } = await supabase.from("organizaciones").update({ nombre }).eq("id", organizacion.id);
  if (error) return { error: "No se pudo guardar." };
  revalidatePath("/app", "layout");
  return { mensaje: "Nombre del bufete actualizado." };
}
