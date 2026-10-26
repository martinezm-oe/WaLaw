import { after, NextResponse, type NextRequest } from "next/server";

import { cerrarDia, correrEslabon } from "@/lib/robot";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MAX_ESLABONES = 400; // freno de seguridad: ~5 horas de cadena como máximo
const ESPERA_REINTENTO_MS = 40_000;

/**
 * Robot diario. Lo llama Vercel Cron a las 4:00 a. m. (hora Colombia) y luego se llama a sí mismo
 * hasta terminar. Protegido con CRON_SECRET (Vercel lo envía en el encabezado Authorization).
 *
 * Cada llamada ("eslabón") responde de inmediato y hace su trabajo en segundo plano (after):
 * así quien la llamó no tiene que esperar ni cortar la conexión, y la cadena nunca se rompe.
 */
export async function GET(request: NextRequest) {
  const secreto = process.env.CRON_SECRET;
  if (!secreto) return NextResponse.json({ error: "Falta CRON_SECRET" }, { status: 500 });
  if (request.headers.get("authorization") !== `Bearer ${secreto}`) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const eslabon = Number(request.nextUrl.searchParams.get("eslabon") ?? 0) || 0;
  const cerrar = request.nextUrl.searchParams.get("accion") === "cerrar";
  const esperar = request.nextUrl.searchParams.get("esperar") === "1";
  const base = process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : request.nextUrl.origin;

  after(async () => {
    const db = createAdminClient();
    // Eslabón final: cierre del día y correos, con sus propios 60 s
    if (cerrar) {
      await cerrarDia(db);
      return;
    }
    // Este eslabón viene a esperar a que los fallidos cumplan sus 10 minutos antes de reintentar
    if (esperar) await new Promise((r) => setTimeout(r, Number(process.env.ROBOT_ESPERA_MS) || ESPERA_REINTENTO_MS));

    const resultado = await correrEslabon(db, { eslabon, presupuestoMs: esperar ? 8_000 : undefined });

    const siguiente = new URL("/api/cron/robot", base);
    siguiente.searchParams.set("eslabon", String(eslabon + 1));
    if (resultado.siguiente === "terminado" || eslabon + 1 >= MAX_ESLABONES) siguiente.searchParams.set("accion", "cerrar");
    else if (resultado.siguiente === "esperar") siguiente.searchParams.set("esperar", "1");
    // El siguiente eslabón responde enseguida (202), así que esta espera es corta
    await fetch(siguiente, { headers: { authorization: `Bearer ${secreto}` }, signal: AbortSignal.timeout(15_000) }).catch(
      () => {}
    );
  });

  return NextResponse.json({ iniciado: true, eslabon }, { status: 202 });
}
