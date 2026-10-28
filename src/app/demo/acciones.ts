"use server";

import { createClient } from "@supabase/supabase-js";

import { enviarCorreo, esc, plantillaCorreo } from "@/lib/correo";
import { getSupabaseEnv } from "@/lib/supabase/env";

export type EstadoDemo = { error?: string; ok?: boolean } | null;

/** Guarda la solicitud de demo (cualquiera puede enviarla; nadie puede leerla desde la app). */
export async function solicitarDemo(_: EstadoDemo, form: FormData): Promise<EstadoDemo> {
  const texto = (k: string, max = 200) => String(form.get(k) ?? "").trim().slice(0, max);
  // Campo trampa: los robots de spam lo llenan, las personas no lo ven
  if (texto("sitio_web")) return { ok: true };

  const nombre = texto("nombre", 120);
  const email = texto("email", 160).toLowerCase();
  const telefono = texto("telefono", 40) || null;
  const bufete = texto("bufete", 160) || null;
  const procesos = Number(texto("procesos", 10)) || null;
  const mensaje = texto("mensaje", 2000) || null;
  if (nombre.length < 2) return { error: "Escribe tu nombre." };
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { error: "Escribe un correo válido." };

  const env = getSupabaseEnv();
  if (!env) return { error: "Por ahora escríbenos directamente: el formulario aún no está conectado." };

  // Cliente anónimo a propósito: la política de la base de datos solo permite insertar
  const supabase = createClient(env.url, env.anonKey, { auth: { persistSession: false } });
  const { error } = await supabase
    .from("solicitudes_demo")
    .insert({ nombre, email, telefono, bufete, procesos_aprox: procesos, mensaje });
  if (error) {
    // El freno contra spam de la base de datos explica el motivo; lo demás es un error genérico
    if (error.message.startsWith("Demasiadas solicitudes")) return { error: error.message };
    return { error: "No se pudo enviar. Intenta de nuevo en un momento." };
  }

  // Aviso a Walaw (si está configurado)
  const aviso = process.env.CORREO_AVISOS_WALAW;
  if (aviso) {
    await enviarCorreo({
      para: aviso,
      asunto: `Nueva solicitud de demo: ${bufete ?? nombre}`,
      html: plantillaCorreo(
        "Nueva solicitud de demo",
        `<p><strong>${esc(nombre)}</strong> · ${esc(email)}${telefono ? ` · ${esc(telefono)}` : ""}</p>
         <p>Bufete: ${esc(bufete ?? "—")} · Procesos aprox.: ${procesos ?? "—"}</p>
         ${mensaje ? `<p style="white-space:pre-wrap">${esc(mensaje)}</p>` : ""}`
      ),
    });
  }
  return { ok: true };
}
