"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { obtenerSesion } from "@/lib/sesion";
import { createAdminClient } from "@/lib/supabase/admin";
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

/**
 * Elimina el bufete con TODOS sus datos (procesos, actuaciones, notas, avisos) y las cuentas de sus
 * miembros. Es el derecho de supresión de la Ley 1581. Solo el admin, escribiendo el nombre del bufete.
 */
export async function eliminarBufete(_: EstadoAjustes, form: FormData): Promise<EstadoAjustes> {
  const { perfil, organizacion } = await obtenerSesion();
  if (perfil.rol !== "admin") return { error: "Solo el administrador puede eliminar el bufete." };
  const escrito = String(form.get("confirmacion") ?? "").trim().toLowerCase();
  if (escrito !== organizacion.nombre.trim().toLowerCase()) {
    return { error: "Escribe el nombre del bufete exactamente como aparece para confirmar." };
  }

  const db = createAdminClient();
  const { data: miembros } = await db.from("usuarios").select("id").eq("organizacion_id", organizacion.id);
  // Borrar el bufete borra en cascada procesos, actuaciones, notas, avisos, invitaciones y perfiles
  const { error } = await db.from("organizaciones").delete().eq("id", organizacion.id);
  if (error) return { error: "No se pudo eliminar. Intenta de nuevo o escríbenos." };
  // Y se quitan los accesos (cuentas de Supabase Auth) de todos los miembros
  for (const m of miembros ?? []) await db.auth.admin.deleteUser(m.id);

  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/ingresar?eliminado=1");
}
