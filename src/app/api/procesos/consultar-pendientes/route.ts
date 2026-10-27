import { NextResponse } from "next/server";

import type { Organizacion, Proceso } from "@/lib/db/tipos";
import { organizacionActiva } from "@/lib/sesion";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { actualizarProceso } from "@/lib/vigilancia";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const POR_LOTE = 3;

/**
 * Hace la primera consulta de los procesos "pendientes" del bufete, de a pocos
 * para no pasar el tiempo límite. La pantalla la llama en bucle mostrando el avance.
 */
export async function POST() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sin sesión" }, { status: 401 });

  const { data: perfil } = await supabase.from("usuarios").select("organizacion:organizaciones(*)").eq("id", user.id).single();
  const org = (perfil as { organizacion: Organizacion } | null)?.organizacion;
  if (!org || !organizacionActiva(org)) {
    return NextResponse.json({ error: "Suscripción vencida", procesados: 0, restantes: 0, resultados: [] }, { status: 403 });
  }

  // Con la sesión del usuario: solo ve los de su bufete
  const { data: pendientes } = await supabase
    .from("procesos")
    .select("*")
    .eq("estado_consulta", "pendiente")
    .eq("archivado", false)
    .order("creado_en")
    .limit(POR_LOTE);

  const admin = createAdminClient();
  const resultados = [];
  for (const p of (pendientes ?? []) as Proceso[]) {
    try {
      resultados.push(await actualizarProceso(admin, p, { completa: true }));
    } catch (err) {
      resultados.push({ procesoId: p.id, estado: "error", nuevas: 0, error: String(err) });
    }
  }

  const { count: restantes } = await supabase
    .from("procesos")
    .select("id", { count: "exact", head: true })
    .eq("estado_consulta", "pendiente")
    .eq("archivado", false);

  return NextResponse.json({ procesados: resultados.length, restantes: restantes ?? 0, resultados });
}
