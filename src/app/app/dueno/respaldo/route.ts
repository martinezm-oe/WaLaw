import type { NextRequest } from "next/server";

import { esDueno } from "@/lib/dueno";
import { obtenerSesion } from "@/lib/sesion";
import { createAdminClient } from "@/lib/supabase/admin";
import { todasLasFilas } from "@/lib/supabase/paginar";

export const dynamic = "force-dynamic";

/** Una celda de CSV: comillas si hace falta, seguro contra fórmulas en Excel. */
function celda(v: unknown) {
  let s = v === null || v === undefined ? "" : String(v);
  if (/^[=+\-@]/.test(s)) s = `'${s}`;
  return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
function csv(filas: Record<string, unknown>[]) {
  if (filas.length === 0) return "";
  const cols = Object.keys(filas[0]);
  return [cols.join(","), ...filas.map((f) => cols.map((c) => celda(f[c])).join(","))].join("\r\n") + "\r\n";
}

/** Respaldo del dueño en CSV: ?tabla=bufetes | pagos. Solo el dueño de Walaw. */
export async function GET(request: NextRequest) {
  const { email } = await obtenerSesion();
  if (!esDueno(email)) return new Response("No autorizado", { status: 404 });
  const tabla = request.nextUrl.searchParams.get("tabla") === "pagos" ? "pagos" : "bufetes";
  const db = createAdminClient();
  let filas: Record<string, unknown>[];
  if (tabla === "pagos") {
    const [{ data: orgs }, { data: pagos }] = await Promise.all([
      todasLasFilas<{ id: string; nombre: string }>((d, h) => db.from("organizaciones").select("id, nombre").range(d, h)),
      todasLasFilas<{ creado_en: string; organizacion_id: string; monto: number; meses: number; medio: string; plan: string | null; referencia: string | null; vence_hasta: string | null }>(
        (d, h) => db.from("pagos").select("creado_en, organizacion_id, monto, meses, medio, plan, referencia, vence_hasta").order("creado_en", { ascending: false }).range(d, h)
      ),
    ]);
    const nombre = new Map(orgs.map((o) => [o.id, o.nombre]));
    filas = pagos.map((p) => ({
      fecha: p.creado_en,
      bufete: nombre.get(p.organizacion_id) ?? "",
      monto: p.monto,
      meses: p.meses,
      medio: p.medio,
      plan: p.plan,
      referencia: p.referencia,
      vence_hasta: p.vence_hasta,
    }));
  } else {
    filas = (
      await todasLasFilas<Record<string, unknown>>((d, h) =>
        db.from("organizaciones").select("nombre, plan, estado_suscripcion, suscripcion_hasta, fecha_fin_prueba, creada_en").order("creada_en").range(d, h)
      )
    ).data;
  }
  return new Response("﻿" + csv(filas), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="walaw-${tabla}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
