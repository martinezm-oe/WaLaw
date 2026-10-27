"use server";

import { redirect } from "next/navigation";

import { VERSION_DOCUMENTOS } from "@/lib/legal";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";
import { rutaSegura, urlBase } from "@/lib/url";

export type EstadoFormulario = { error?: string; mensaje?: string } | null;

const SIN_SUPABASE: EstadoFormulario = {
  error: "Walaw aún no está conectado a la base de datos (modo demo). Falta configurar Supabase.",
};

function texto(form: FormData, campo: string) {
  return String(form.get(campo) ?? "").trim();
}

/** Traduce los errores de Supabase Auth a mensajes claros en español. */
function traducirError(mensaje: string) {
  const m = mensaje.toLowerCase();
  if (m.includes("invalid login credentials")) return "Correo o contraseña incorrectos.";
  if (m.includes("email not confirmed")) return "Debes confirmar tu correo. Revisa tu bandeja de entrada.";
  if (m.includes("already registered") || m.includes("already been registered"))
    return "Ya existe una cuenta con ese correo. Intenta ingresar o recuperar tu contraseña.";
  if (m.includes("password") && (m.includes("6 characters") || m.includes("at least")))
    return "La contraseña debe tener al menos 8 caracteres.";
  if (m.includes("rate limit") || m.includes("too many"))
    return "Demasiados intentos. Espera unos minutos y vuelve a intentar.";
  if (m.includes("same password")) return "La nueva contraseña debe ser distinta a la anterior.";
  return "No se pudo completar la operación. Intenta de nuevo.";
}

export async function ingresar(_: EstadoFormulario, form: FormData): Promise<EstadoFormulario> {
  if (!isSupabaseConfigured()) return SIN_SUPABASE;
  const email = texto(form, "email");
  const password = String(form.get("password") ?? "");
  if (!email || !password) return { error: "Escribe tu correo y tu contraseña." };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return { error: traducirError(error.message) };
  redirect(rutaSegura(texto(form, "siguiente")));
}

export async function registrar(_: EstadoFormulario, form: FormData): Promise<EstadoFormulario> {
  if (!isSupabaseConfigured()) return SIN_SUPABASE;
  const nombre = texto(form, "nombre");
  const bufete = texto(form, "bufete");
  const email = texto(form, "email");
  const password = String(form.get("password") ?? "");
  const invitacion = texto(form, "invitacion");

  if (nombre.length < 2) return { error: "Escribe tu nombre." };
  if (!invitacion && bufete.length < 2) return { error: "Escribe el nombre de tu bufete o firma." };
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { error: "Escribe un correo válido." };
  if (password.length < 8) return { error: "La contraseña debe tener al menos 8 caracteres." };
  if (form.get("acepto") !== "1") {
    return { error: "Para crear la cuenta debes aceptar los términos de uso y la política de datos." };
  }
  // Prueba de la autorización (Ley 1581): qué versión aceptó y cuándo. Queda guardada con la cuenta.
  const aceptacion = { acepto_documentos: VERSION_DOCUMENTOS, acepto_en: new Date().toISOString() };

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      // Estos datos los usa la base de datos para crear el bufete o unirlo al que lo invitó
      data: invitacion ? { nombre, invitacion, ...aceptacion } : { nombre, bufete, ...aceptacion },
      emailRedirectTo: `${await urlBase()}/auth/callback?siguiente=/app`,
    },
  });
  if (error) return { error: traducirError(error.message) };

  // Si Supabase pide confirmar el correo, todavía no hay sesión
  if (!data.session) {
    return {
      mensaje: `Te enviamos un correo a ${email}. Abre el enlace para activar tu cuenta.`,
    };
  }
  redirect("/app");
}

export async function recuperarClave(_: EstadoFormulario, form: FormData): Promise<EstadoFormulario> {
  if (!isSupabaseConfigured()) return SIN_SUPABASE;
  const email = texto(form, "email");
  if (!email) return { error: "Escribe tu correo." };

  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${await urlBase()}/auth/callback?siguiente=/actualizar-clave`,
  });
  if (error && !error.message.toLowerCase().includes("not found")) {
    return { error: traducirError(error.message) };
  }
  // Mismo mensaje exista o no la cuenta, para no revelar qué correos están registrados
  return { mensaje: "Si ese correo tiene cuenta, te llegará un enlace para crear una nueva contraseña." };
}

export async function actualizarClave(_: EstadoFormulario, form: FormData): Promise<EstadoFormulario> {
  if (!isSupabaseConfigured()) return SIN_SUPABASE;
  const password = String(form.get("password") ?? "");
  const confirmacion = String(form.get("confirmacion") ?? "");
  if (password.length < 8) return { error: "La contraseña debe tener al menos 8 caracteres." };
  if (password !== confirmacion) return { error: "Las contraseñas no coinciden." };

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password });
  if (error) return { error: traducirError(error.message) };
  redirect("/app");
}

export async function salir() {
  if (isSupabaseConfigured()) {
    const supabase = await createClient();
    await supabase.auth.signOut();
  }
  redirect("/ingresar");
}
