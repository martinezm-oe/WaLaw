"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { obtenerSesion } from "@/lib/sesion";
import { createClient } from "@/lib/supabase/server";

export type EstadoCliente = { error?: string; mensaje?: string } | null;

/** Lee y valida los datos del formulario (la base de datos vuelve a validar el formato). */
function leer(form: FormData) {
  const t = (k: string, max: number) => String(form.get(k) ?? "").trim().slice(0, max) || null;
  const datos = {
    nombre: t("nombre", 160) ?? "",
    documento: t("documento", 20),
    telefono: t("telefono", 20),
    email: t("email", 160)?.toLowerCase() ?? null,
    notas: t("notas", 4000),
  };
  if (datos.nombre.length < 2) return { error: "Escribe el nombre del cliente." };
  if (datos.documento && !/^[0-9A-Za-z.\- ]{3,20}$/.test(datos.documento)) return { error: "La cédula o NIT tiene caracteres no válidos." };
  if (datos.telefono && !/^\+?[0-9 ()-]{7,20}$/.test(datos.telefono)) return { error: "Escribe un teléfono válido (solo números)." };
  if (datos.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(datos.email)) return { error: "Escribe un correo válido." };
  return { datos };
}

export async function crearCliente(_: EstadoCliente, form: FormData): Promise<EstadoCliente> {
  await obtenerSesion();
  const r = leer(form);
  if ("error" in r) return { error: r.error };
  const supabase = await createClient();
  const { data, error } = await supabase.from("clientes").insert(r.datos).select("id").single();
  if (error || !data) return { error: "No se pudo crear el cliente. Intenta de nuevo." };
  revalidatePath("/app/clientes");
  redirect(`/app/clientes/${data.id}`);
}

export async function guardarCliente(_: EstadoCliente, form: FormData): Promise<EstadoCliente> {
  await obtenerSesion();
  const id = String(form.get("id"));
  const r = leer(form);
  if ("error" in r) return { error: r.error };
  const supabase = await createClient();
  const { error } = await supabase.from("clientes").update(r.datos).eq("id", id);
  if (error) return { error: "No se pudo guardar. Intenta de nuevo." };
  revalidatePath(`/app/clientes/${id}`);
  revalidatePath("/app/clientes");
  return { mensaje: "Cambios guardados." };
}

export async function eliminarCliente(form: FormData) {
  const { perfil } = await obtenerSesion();
  if (perfil.rol !== "admin") return;
  const supabase = await createClient();
  // Sus procesos no se borran: quedan sin cliente
  await supabase.from("clientes").delete().eq("id", String(form.get("id")));
  revalidatePath("/app/clientes");
  redirect("/app/clientes");
}

/** Liga (o desliga, si cliente está vacío) un proceso a un cliente. RLS + disparador: solo del mismo bufete. */
export async function ligarProceso(form: FormData) {
  await obtenerSesion();
  const proceso = String(form.get("proceso"));
  const cliente = String(form.get("cliente") ?? "") || null;
  const volver = String(form.get("volver") ?? "");
  const supabase = await createClient();
  await supabase.from("procesos").update({ cliente_id: cliente }).eq("id", proceso);
  revalidatePath(`/app/procesos/${proceso}`);
  if (cliente) revalidatePath(`/app/clientes/${cliente}`);
  if (volver.startsWith("/app/")) revalidatePath(volver);
}
