"use server";

import { revalidatePath } from "next/cache";
import { notFound } from "next/navigation";

import type { Plan } from "@/lib/db/tipos";
import { esDueno, sumarMeses } from "@/lib/dueno";
import { fechaBogota, obtenerSesion } from "@/lib/sesion";
import { createAdminClient } from "@/lib/supabase/admin";

const PLANES: Plan[] = ["basico", "profesional", "firma"];

/** Toda acción del panel vuelve a comprobar que quien la pide es dueño de Walaw. */
async function soloDueno() {
  const { email } = await obtenerSesion();
  if (!esDueno(email)) notFound();
  return createAdminClient();
}

async function leerBufete(db: ReturnType<typeof createAdminClient>, id: string) {
  const { data } = await db.from("organizaciones").select("estado_suscripcion, suscripcion_hasta, fecha_fin_prueba").eq("id", id).single();
  return data;
}

/** Activa (o renueva) el plan pagado por N meses. Si ya estaba activo, suma desde su fecha de vencimiento. */
export async function activarPlan(form: FormData) {
  const db = await soloDueno();
  const id = String(form.get("id"));
  const plan = form.get("plan") as Plan;
  const meses = Number(form.get("meses"));
  if (!PLANES.includes(plan) || ![1, 3, 6, 12].includes(meses)) return;
  const actual = await leerBufete(db, id);
  if (!actual) return;
  const hoy = fechaBogota();
  const base =
    actual.estado_suscripcion === "activa" && actual.suscripcion_hasta && actual.suscripcion_hasta >= hoy ? actual.suscripcion_hasta : hoy;
  await db
    .from("organizaciones")
    .update({ plan, estado_suscripcion: "activa", suscripcion_hasta: sumarMeses(base, meses) })
    .eq("id", id);
  revalidatePath("/app/dueno");
}

/** Activo sin fecha de vencimiento (para el bufete propio o acuerdos especiales). */
export async function activarSinVencimiento(form: FormData) {
  const db = await soloDueno();
  const plan = form.get("plan") as Plan;
  await db
    .from("organizaciones")
    .update({ plan: PLANES.includes(plan) ? plan : "firma", estado_suscripcion: "activa", suscripcion_hasta: null })
    .eq("id", String(form.get("id")));
  revalidatePath("/app/dueno");
}

/** Da más días de prueba (contados desde hoy o desde el fin de la prueba actual, lo que sea más tarde). */
export async function extenderPrueba(form: FormData) {
  const db = await soloDueno();
  const id = String(form.get("id"));
  const dias = Number(form.get("dias"));
  if (![7, 15, 30].includes(dias)) return;
  const actual = await leerBufete(db, id);
  if (!actual) return;
  const desde = Math.max(Date.now(), actual.estado_suscripcion === "prueba" ? Date.parse(actual.fecha_fin_prueba) : 0);
  await db
    .from("organizaciones")
    .update({ plan: "prueba", estado_suscripcion: "prueba", fecha_fin_prueba: new Date(desde + dias * 86_400_000).toISOString() })
    .eq("id", id);
  revalidatePath("/app/dueno");
}

/** Suspende la vigilancia (no borra nada: los datos se siguen viendo y exportando). */
export async function suspender(form: FormData) {
  const db = await soloDueno();
  await db.from("organizaciones").update({ estado_suscripcion: "vencida" }).eq("id", String(form.get("id")));
  revalidatePath("/app/dueno");
}

/** "¿Te llamamos?": marca la solicitud como atendida (o la vuelve a dejar pendiente). */
export async function marcarLlamada(form: FormData) {
  const db = await soloDueno();
  const atendida = form.get("atendida") === "1";
  await db
    .from("solicitudes_llamada")
    .update({ atendida_en: atendida ? new Date().toISOString() : null })
    .eq("id", String(form.get("id")));
  revalidatePath("/app/dueno");
}

/**
 * Registra un pago de una suscripción y, de una vez, activa/renueva el plan por los meses pagados
 * (suma desde la fecha de vencimiento si aún está vigente, como activarPlan). Inspirado en el panel de cobros de Insolvencia OS.
 */
export async function registrarPago(form: FormData) {
  const db = await soloDueno();
  const id = String(form.get("id"));
  const monto = Number(form.get("monto"));
  const meses = Number(form.get("meses"));
  const medio = String(form.get("medio") ?? "transferencia");
  const plan = form.get("plan") as Plan;
  const referencia = String(form.get("referencia") ?? "").trim().slice(0, 120) || null;
  const MEDIOS = ["transferencia", "nequi", "daviplata", "wompi", "pse", "efectivo", "otro"];
  if (!Number.isFinite(monto) || monto < 0 || ![1, 3, 6, 12].includes(meses) || !MEDIOS.includes(medio) || !PLANES.includes(plan)) return;
  const actual = await leerBufete(db, id);
  if (!actual) return;
  const hoy = fechaBogota();
  const base =
    actual.estado_suscripcion === "activa" && actual.suscripcion_hasta && actual.suscripcion_hasta >= hoy ? actual.suscripcion_hasta : hoy;
  const vence = sumarMeses(base, meses);
  await db.from("organizaciones").update({ plan, estado_suscripcion: "activa", suscripcion_hasta: vence }).eq("id", id);
  await db.from("pagos").insert({ organizacion_id: id, monto, meses, medio, plan, referencia, vence_hasta: vence });
  revalidatePath("/app/dueno");
}
