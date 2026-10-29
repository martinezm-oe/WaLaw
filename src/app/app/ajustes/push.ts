"use server";

import { mensajePrueba } from "@/lib/push-mensajes";
import { enviarPush, pushConfigurado } from "@/lib/push";
import { obtenerSesion } from "@/lib/sesion";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

type SuscripcionNavegador = { endpoint?: string; keys?: { p256dh?: string; auth?: string } };

/** Guarda el aparato de esta persona (la base de datos solo deja guardarlo a su nombre). */
export async function guardarAparato(sub: SuscripcionNavegador, aparato: string): Promise<{ ok: boolean; error?: string }> {
  await obtenerSesion();
  if (!pushConfigurado()) return { ok: false, error: "Las notificaciones aún no están configuradas en Walaw." };
  const endpoint = String(sub?.endpoint ?? "");
  const p256dh = String(sub?.keys?.p256dh ?? "");
  const auth = String(sub?.keys?.auth ?? "");
  if (!endpoint.startsWith("https://") || !p256dh || !auth) return { ok: false, error: "El navegador no entregó una suscripción válida." };
  const supabase = await createClient();
  // Si ese aparato ya estaba (por ejemplo, tras reinstalar), se reemplaza
  await supabase.from("suscripciones_push").delete().eq("endpoint", endpoint);
  const { error } = await supabase.from("suscripciones_push").insert({ endpoint, p256dh, auth, aparato: aparato.slice(0, 200) || null });
  if (error) return { ok: false, error: "No se pudo guardar. Intenta de nuevo." };
  return { ok: true };
}

export async function quitarAparato(endpoint: string) {
  await obtenerSesion();
  const supabase = await createClient();
  await supabase.from("suscripciones_push").delete().eq("endpoint", String(endpoint));
}

/** Manda una notificación de prueba a los aparatos de esta persona. */
export async function probarNotificacion(): Promise<{ enviados: number }> {
  const { userId } = await obtenerSesion();
  const r = await enviarPush(createAdminClient(), new Map([[userId, mensajePrueba()]]));
  return { enviados: r.enviados };
}
