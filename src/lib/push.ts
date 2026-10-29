import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import webpush from "web-push";

import { radicadoLegible, titulo } from "@/lib/formato";
import { mensajeAvisos, type MensajePush } from "@/lib/push-mensajes";
import { todasLasFilas } from "@/lib/supabase/paginar";

/**
 * Notificaciones en el celular (Web Push). Necesita dos llaves en Vercel (ver PROGRESO.md):
 * NEXT_PUBLIC_VAPID_PUBLIC_KEY y VAPID_PRIVATE_KEY. Sin ellas no se ofrece ni se envía nada.
 */
export function pushConfigurado() {
  return Boolean(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);
}

type Suscripcion = { id: string; usuario_id: string; endpoint: string; p256dh: string; auth: string };

/** Envía un mensaje a todos los aparatos de cada persona. Borra los aparatos que ya no existen (404/410). */
export async function enviarPush(db: SupabaseClient, porUsuario: Map<string, MensajePush>) {
  if (!pushConfigurado() || porUsuario.size === 0) return { enviados: 0, fallidos: 0 };
  webpush.setVapidDetails(
    process.env.VAPID_SUBJECT || "mailto:avisos@walaw.co",
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!,
    process.env.VAPID_PRIVATE_KEY!
  );
  const ids = [...porUsuario.keys()];
  const subs: Suscripcion[] = [];
  for (let i = 0; i < ids.length; i += 200) {
    const { data } = await db.from("suscripciones_push").select("id, usuario_id, endpoint, p256dh, auth").in("usuario_id", ids.slice(i, i + 200));
    subs.push(...((data ?? []) as Suscripcion[]));
  }
  let enviados = 0;
  let fallidos = 0;
  const vencidas: string[] = [];
  for (const s of subs) {
    const mensaje = porUsuario.get(s.usuario_id);
    if (!mensaje) continue;
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(mensaje), {
        TTL: 6 * 3600, // si el celular está apagado, la notificación espera hasta 6 horas
        timeout: 10_000,
      });
      enviados++;
    } catch (err) {
      const status = (err as { statusCode?: number }).statusCode;
      if (status === 404 || status === 410) vencidas.push(s.id); // el aparato ya no acepta notificaciones
      else fallidos++;
    }
  }
  if (vencidas.length) await db.from("suscripciones_push").delete().in("id", vencidas);
  return { enviados, fallidos };
}

type AvisoPendiente = {
  id: string;
  usuario_id: string;
  proceso: { alias: string | null; despacho: string | null; radicado: string } | null;
};

/**
 * Notifica en el celular los avisos que aún no se han notificado (últimas 48 h): un mensaje por persona.
 * Lo llaman el cierre de la mañana y el de la tarde; cada aviso se notifica una sola vez.
 */
export async function notificarAvisosPendientes(db: SupabaseClient) {
  if (!pushConfigurado()) return { enviados: 0, fallidos: 0 };
  const desde = new Date(Date.now() - 48 * 3600_000).toISOString();
  const { data } = await todasLasFilas((i, f) =>
    db
      .from("notificaciones")
      .select("id, usuario_id, proceso:procesos(alias, despacho, radicado)")
      .eq("enviada_push", false)
      .eq("leida", false)
      .gte("creada_en", desde)
      .order("id")
      .range(i, f)
  );
  const avisos = data as unknown as AvisoPendiente[];
  if (avisos.length === 0) return { enviados: 0, fallidos: 0 };

  const porUsuario = new Map<string, { cuantas: number; procesos: Set<string> }>();
  for (const a of avisos) {
    const e = porUsuario.get(a.usuario_id) ?? { cuantas: 0, procesos: new Set<string>() };
    e.cuantas++;
    if (a.proceso) e.procesos.add(a.proceso.alias || titulo(a.proceso.despacho) || radicadoLegible(a.proceso.radicado));
    porUsuario.set(a.usuario_id, e);
  }
  const mensajes = new Map([...porUsuario].map(([u, e]) => [u, mensajeAvisos(e.cuantas, [...e.procesos])]));
  const r = await enviarPush(db, mensajes);
  // Se marcan aunque la persona no tenga aparatos: si los activa después, no le llega lo viejo de golpe
  const ids = avisos.map((a) => a.id);
  for (let i = 0; i < ids.length; i += 500) {
    await db.from("notificaciones").update({ enviada_push: true }).in("id", ids.slice(i, i + 500));
  }
  return r;
}
