import "server-only";

import { redirect } from "next/navigation";
import { cache } from "react";

import type { Organizacion, Usuario } from "@/lib/db/tipos";
import { createClient } from "@/lib/supabase/server";

export type Sesion = {
  userId: string;
  email: string;
  perfil: Usuario;
  organizacion: Organizacion;
};

/**
 * Devuelve quién está usando la app (perfil + bufete). Si no hay sesión, manda a /ingresar.
 * `cache` evita repetir la consulta si varias partes de la página la piden.
 */
export const obtenerSesion = cache(async (): Promise<Sesion> => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/ingresar");

  const { data: perfil } = await supabase
    .from("usuarios")
    .select("*, organizacion:organizaciones(*)")
    .eq("id", user.id)
    .single();

  if (!perfil) {
    // Cuenta sin perfil (no debería pasar: lo crea la base de datos al registrarse)
    redirect("/ingresar?error=perfil");
  }

  const { organizacion, ...resto } = perfil as Usuario & { organizacion: Organizacion };
  return { userId: user.id, email: user.email ?? resto.email, perfil: resto, organizacion };
});

/**
 * ¿El bufete puede usar la vigilancia? Igual que `organizacion_activa()` en la base de datos:
 * suscripción activa o prueba vigente. Si no, el robot no lo consulta y tampoco se permite
 * consultar a mano (los datos ya guardados se siguen pudiendo ver).
 */
export function organizacionActiva(org: Organizacion, ahora = new Date()) {
  if (org.estado_suscripcion === "activa") return !org.suscripcion_hasta || org.suscripcion_hasta >= fechaBogota(ahora);
  return org.estado_suscripcion === "prueba" && new Date(org.fecha_fin_prueba).getTime() > ahora.getTime();
}

/** Fecha de hoy en Colombia, AAAA-MM-DD */
export function fechaBogota(ahora = new Date()) {
  return ahora.toLocaleDateString("en-CA", { timeZone: "America/Bogota" });
}

/** Días que le quedan a una suscripción pagada con fecha de vencimiento (null si no vence). */
export function diasDeSuscripcion(org: Organizacion, ahora = new Date()) {
  if (org.estado_suscripcion !== "activa" || !org.suscripcion_hasta) return null;
  const ms = Date.parse(`${org.suscripcion_hasta}T00:00:00Z`) - Date.parse(`${fechaBogota(ahora)}T00:00:00Z`);
  return Math.max(0, Math.round(ms / 86_400_000) + 1); // incluye el último día
}

/** Días de prueba que le quedan al bufete (0 si ya venció). */
export function diasDePrueba(org: Organizacion, ahora = new Date()) {
  const ms = new Date(org.fecha_fin_prueba).getTime() - ahora.getTime();
  return Math.max(0, Math.ceil(ms / 86_400_000));
}
