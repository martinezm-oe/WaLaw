import { NextResponse } from "next/server";

import type { Organizacion, Proceso } from "@/lib/db/tipos";
import { organizacionActiva } from "@/lib/sesion";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { actualizarProceso } from "@/lib/vigilancia";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const POR_LOTE = 3;
/** Vercel corta a los 60 s: las consultas terminan a más tardar a los 50 s (si la Rama está lenta, quedan "no consultado") */
const LIMITE_MS = 50_000;
/** Para empezar otro proceso del lote deben quedar al menos 10 s; si no, queda pendiente para la siguiente llamada */
const MARGEN_MS = 10_000;

/** Si la pantalla manda `{ ids: [...] }`, solo se consultan esos (p. ej. los de una carga pegada). */
async function leerIds(request: Request): Promise<string[] | null> {
  const cuerpo = await request.json().catch(() => null);
  const ids = (cuerpo as { ids?: unknown } | null)?.ids;
  if (!Array.isArray(ids)) return null;
  return ids.filter((x): x is string => typeof x === "string" && /^[0-9a-f-]{36}$/.test(x)).slice(0, 500);
}

/**
 * Hace la primera consulta de los procesos "pendientes" del bufete, de a pocos
 * para no pasar el tiempo límite. La pantalla la llama en bucle mostrando el avance.
 */
export async function POST(request: Request) {
  const limite = Date.now() + LIMITE_MS;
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

  const ids = await leerIds(request);
  if (ids && ids.length === 0) return NextResponse.json({ procesados: 0, restantes: 0, resultados: [] });

  // Con la sesión del usuario: solo ve los de su bufete
  let consulta = supabase.from("procesos").select("*").eq("estado_consulta", "pendiente").eq("archivado", false);
  if (ids) consulta = consulta.in("id", ids);
  const { data: pendientes } = await consulta.order("creado_en").limit(POR_LOTE);

  const admin = createAdminClient();
  const resultados = [];
  for (const p of (pendientes ?? []) as Proceso[]) {
    // El primero siempre se consulta (así la pantalla siempre avanza); los demás, si alcanza el tiempo
    if (resultados.length > 0 && limite - Date.now() < MARGEN_MS) break;
    try {
      resultados.push(await actualizarProceso(admin, p, { completa: true, limite }));
    } catch (err) {
      resultados.push({ procesoId: p.id, estado: "error", nuevas: 0, error: String(err) });
    }
  }

  let cuenta = supabase
    .from("procesos")
    .select("id", { count: "exact", head: true })
    .eq("estado_consulta", "pendiente")
    .eq("archivado", false);
  if (ids) cuenta = cuenta.in("id", ids);
  const { count: restantes } = await cuenta;

  return NextResponse.json({ procesados: resultados.length, restantes: restantes ?? 0, resultados });
}
