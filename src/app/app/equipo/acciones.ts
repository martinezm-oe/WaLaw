"use server";

import { revalidatePath } from "next/cache";

import { enviarCorreo, esc, plantillaCorreo } from "@/lib/correo";
import { cupoUsuarios, mensajeLimite } from "@/lib/cupos";
import { obtenerSesion } from "@/lib/sesion";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { urlBase } from "@/lib/url";

export type EstadoInvitar = { error?: string; enlace?: string; mensaje?: string } | null;

export async function invitar(_: EstadoInvitar, form: FormData): Promise<EstadoInvitar> {
  const { perfil, organizacion } = await obtenerSesion();
  if (perfil.rol !== "admin") return { error: "Solo el administrador puede invitar." };

  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const rol = form.get("rol") === "admin" ? "admin" : "abogado";
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { error: "Escribe un correo válido." };

  const supabase = await createClient();
  const { data: yaEsta } = await supabase.from("usuarios").select("id").ilike("email", email).maybeSingle();
  if (yaEsta) return { error: "Esa persona ya hace parte de tu bufete." };

  // Una invitación pendiente al mismo correo se reemplaza: no ocupa un cupo nuevo
  const { data: pendiente } = await supabase.from("invitaciones").select("id").ilike("email", email).is("aceptada_en", null).maybeSingle();
  if (!pendiente && (await cupoUsuarios(supabase, organizacion)).disponibles === 0) {
    return { error: mensajeLimite(organizacion, "usuarios") };
  }

  // Si ya había una invitación pendiente para ese correo, se reemplaza por una nueva
  await supabase.from("invitaciones").delete().ilike("email", email).is("aceptada_en", null);
  const { data: inv, error } = await supabase
    .from("invitaciones")
    .insert({ email, rol })
    .select("token")
    .single();
  if (error || !inv) return { error: "No se pudo crear la invitación. Intenta de nuevo." };

  const enlace = `${await urlBase()}/invitacion/${inv.token}`;
  const envio = await enviarCorreo({
    para: email,
    asunto: `${perfil.nombre} te invitó a ${organizacion.nombre} en Walaw`,
    html: plantillaCorreo(
      `Te invitaron a ${organizacion.nombre}`,
      `<p style="line-height:1.5">${esc(perfil.nombre)} te invitó a usar Walaw, la plataforma con la que el bufete vigila sus procesos judiciales.</p>
       <p style="margin:24px 0"><a href="${enlace}" style="background:#1e2a4a;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:600">Aceptar invitación</a></p>
       <p style="font-size:13px;color:#6b7280">El enlace vence en 7 días.</p>`
    ),
    texto: `${perfil.nombre} te invitó a ${organizacion.nombre} en Walaw. Acepta aquí: ${enlace}`,
  });

  revalidatePath("/app/equipo");
  return envio.enviado
    ? { mensaje: `Invitación enviada a ${email}.`, enlace }
    : { mensaje: `Invitación creada. Envíale este enlace a ${email} (por WhatsApp o correo):`, enlace };
}

export async function cancelarInvitacion(form: FormData) {
  const { perfil } = await obtenerSesion();
  if (perfil.rol !== "admin") return;
  const supabase = await createClient();
  await supabase.from("invitaciones").delete().eq("id", String(form.get("id")));
  revalidatePath("/app/equipo");
}

export async function cambiarRol(form: FormData) {
  const { perfil } = await obtenerSesion();
  const id = String(form.get("id"));
  if (perfil.rol !== "admin" || id === perfil.id) return;
  const rol = form.get("rol") === "admin" ? "admin" : "abogado";
  const supabase = await createClient();
  await supabase.from("usuarios").update({ rol }).eq("id", id);
  revalidatePath("/app/equipo");
}

export async function retirarUsuario(form: FormData) {
  const { perfil } = await obtenerSesion();
  const id = String(form.get("id"));
  if (perfil.rol !== "admin" || id === perfil.id) return;
  const supabase = await createClient();
  // RLS garantiza que solo se borre si es de este bufete
  const { count } = await supabase.from("usuarios").delete({ count: "exact" }).eq("id", id);
  if (count && process.env.SUPABASE_SERVICE_ROLE_KEY) {
    // Quitar también su acceso (cuenta de Supabase Auth)
    await createAdminClient().auth.admin.deleteUser(id);
  }
  revalidatePath("/app/equipo");
}
