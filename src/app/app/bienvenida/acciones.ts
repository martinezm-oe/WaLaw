"use server";

import { revalidatePath } from "next/cache";

import type { HorarioLlamada } from "@/lib/db/tipos";
import { enviarCorreo, esc, plantillaCorreo } from "@/lib/correo";
import { HORARIOS_LLAMADA as HORARIOS, telefonoValido } from "@/lib/llamadas";
import { obtenerSesion } from "@/lib/sesion";
import { createClient } from "@/lib/supabase/server";

/** Guarda que la persona ya vio (o saltó) el recorrido de bienvenida. */
export async function marcarBienvenidaVista() {
  const { userId } = await obtenerSesion();
  const supabase = await createClient();
  await supabase.from("usuarios").update({ bienvenida_vista_en: new Date().toISOString() }).eq("id", userId);
}

export type EstadoLlamada = { ok?: boolean; error?: string; telefono?: string; horario?: HorarioLlamada } | null;

/** "¿Te llamamos?": guarda la solicitud (la ve el dueño de Walaw en su panel) y le avisa por correo si está configurado. */
export async function pedirLlamada(_: EstadoLlamada, form: FormData): Promise<EstadoLlamada> {
  const { userId, email, perfil, organizacion } = await obtenerSesion();
  const telefono = String(form.get("telefono") ?? "").trim().slice(0, 30);
  const horarioRaw = String(form.get("horario") ?? "cualquiera");
  const horario: HorarioLlamada = horarioRaw in HORARIOS ? (horarioRaw as HorarioLlamada) : "cualquiera";
  const motivo = String(form.get("motivo") ?? "").trim().slice(0, 1000) || null;

  if (!telefonoValido(telefono)) {
    return { error: "Escribe un número de celular o teléfono válido (por ejemplo 300 123 4567)." };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("solicitudes_llamada").insert({
    organizacion_id: organizacion.id,
    usuario_id: userId,
    nombre: perfil.nombre,
    email,
    telefono,
    horario,
    motivo,
  });
  if (error) {
    if (error.message.startsWith("Ya recibimos")) return { error: error.message };
    return { error: "No se pudo enviar. Intenta de nuevo en un momento." };
  }

  const aviso = process.env.CORREO_AVISOS_WALAW;
  if (aviso) {
    await enviarCorreo({
      para: aviso,
      asunto: `¿Te llamamos?: ${organizacion.nombre}`,
      html: plantillaCorreo(
        "Un bufete pidió que lo llamen",
        `<p><strong>${esc(perfil.nombre)}</strong> · ${esc(organizacion.nombre)}</p>
         <p>${esc(telefono)} · ${esc(email)} · ${HORARIOS[horario]}</p>
         ${motivo ? `<p style="white-space:pre-wrap">${esc(motivo)}</p>` : ""}`
      ),
    }).catch(() => undefined);
  }
  revalidatePath("/app/ayuda");
  return { ok: true, telefono, horario };
}
