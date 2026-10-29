import { NextResponse } from "next/server";

import type { Organizacion } from "@/lib/db/tipos";
import { consultarDocumentosActuacion } from "@/lib/fuentes/cpnu-documentos";
import { organizacionActiva } from "@/lib/suscripcion";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
// Peor caso del cliente de documentos: 15 s + 1 s de espera + 15 s del reintento
export const maxDuration = 40;

/**
 * Lista de documentos de una actuación, pedida en vivo a la Rama Judicial cuando el abogado la abre.
 * Con la sesión del usuario: la seguridad de la base (RLS) solo deja ver actuaciones de su bufete.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) return NextResponse.json({ error: "Actuación no válida" }, { status: 400 });

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sin sesión" }, { status: 401 });

  // Con la prueba o la suscripción vencida, Walaw no consulta a la Rama (igual que el robot)
  const { data: perfil } = await supabase.from("usuarios").select("organizacion:organizaciones(*)").eq("id", user.id).single();
  const org = (perfil as { organizacion: Organizacion } | null)?.organizacion;
  if (!org || !organizacionActiva(org)) {
    return NextResponse.json({ error: "Tu prueba o suscripción venció. Renuévala para ver los documentos." }, { status: 403 });
  }

  const { data: act } = await supabase
    .from("actuaciones")
    .select("id, id_fuente, con_documentos, origen, proceso:procesos(fuente)")
    .eq("id", id)
    .maybeSingle();
  if (!act) return NextResponse.json({ error: "Actuación no encontrada" }, { status: 404 });

  const fuente = (act.proceso as { fuente?: string } | null)?.fuente;
  if (!act.con_documentos || act.origen !== null || fuente !== "cpnu" || typeof act.id_fuente !== "number") {
    return NextResponse.json({ documentos: [] });
  }

  const r = await consultarDocumentosActuacion(act.id_fuente);
  if (r.estado === "error") return NextResponse.json({ error: r.error }, { status: 502 });
  return NextResponse.json({ documentos: r.documentos }, { headers: { "Cache-Control": "private, max-age=300" } });
}
