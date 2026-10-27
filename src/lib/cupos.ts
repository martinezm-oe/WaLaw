import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import type { Organizacion } from "@/lib/db/tipos";
import { limitesDe, pesos, PLANES } from "@/lib/planes";

/**
 * Cupos del plan del bufete. Se cuentan con la sesión del usuario (RLS: solo su bufete).
 * Los procesos archivados no cuentan porque no se vigilan.
 */
export async function cupoProcesos(supabase: SupabaseClient, org: Organizacion) {
  const { count } = await supabase.from("procesos").select("id", { count: "exact", head: true }).eq("archivado", false);
  const { procesos: limite } = limitesDe(org.plan);
  const usados = count ?? 0;
  return { usados, limite, disponibles: Math.max(0, limite - usados) };
}

/** Personas del bufete más invitaciones pendientes (cada invitación aparta un cupo). */
export async function cupoUsuarios(supabase: SupabaseClient, org: Organizacion) {
  const [{ count: personas }, { count: invitaciones }] = await Promise.all([
    supabase.from("usuarios").select("id", { count: "exact", head: true }),
    supabase.from("invitaciones").select("id", { count: "exact", head: true }).is("aceptada_en", null),
  ]);
  const { usuarios: limite } = limitesDe(org.plan);
  const usados = (personas ?? 0) + (invitaciones ?? 0);
  return { usados, limite, disponibles: Math.max(0, limite - usados) };
}

/** Mensaje claro cuando se llega al límite, con el siguiente plan sugerido. */
export function mensajeLimite(org: Organizacion, que: "procesos" | "usuarios") {
  const { nombre, procesos, usuarios } = limitesDe(org.plan);
  const cupo = que === "procesos" ? `${procesos.toLocaleString("es-CO")} procesos activos` : `${usuarios} personas`;
  const enPrueba = org.estado_suscripcion === "prueba";
  const siguiente = PLANES.find((p) => (que === "procesos" ? p.procesos > procesos : p.usuarios === "ilimitados" || p.usuarios > usuarios));
  const base = enPrueba
    ? `La prueba gratuita permite hasta ${cupo}.`
    : `Tu plan ${nombre} permite hasta ${cupo}.`;
  const sugerencia = siguiente
    ? ` Para más, cambia al plan ${siguiente.nombre} (${pesos(siguiente.mensual)} al mes) escribiéndonos desde la página de planes.`
    : " Escríbenos desde la página de planes para un plan a tu medida.";
  const archivar = que === "procesos" ? " También puedes archivar procesos terminados: los archivados no cuentan." : "";
  return base + sugerencia + archivar;
}
