/** Reglas de suscripción sin dependencias del servidor (las usan la app, el robot y los correos). */
import type { Organizacion } from "@/lib/db/tipos";

/**
 * ¿El bufete puede usar la vigilancia? Igual que `organizacion_activa()` en la base de datos:
 * suscripción activa o prueba vigente. Si no, el robot no lo consulta y tampoco se permite
 * consultar a mano (los datos ya guardados se siguen pudiendo ver).
 */
export function organizacionActiva(org: Pick<Organizacion, "estado_suscripcion" | "suscripcion_hasta" | "fecha_fin_prueba">, ahora = new Date()) {
  if (org.estado_suscripcion === "activa") return !org.suscripcion_hasta || org.suscripcion_hasta >= fechaBogota(ahora);
  return org.estado_suscripcion === "prueba" && new Date(org.fecha_fin_prueba).getTime() > ahora.getTime();
}

/** Fecha de hoy en Colombia, AAAA-MM-DD */
export function fechaBogota(ahora = new Date()) {
  return ahora.toLocaleDateString("en-CA", { timeZone: "America/Bogota" });
}
