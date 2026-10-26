import { NextResponse, type NextRequest } from "next/server";

import { consultarRadicadoCpnu, CpnuError, esRadicadoValido } from "@/lib/fuentes/cpnu-spike";

// SPIKE: ruta temporal para validar la conexión con CPNU desde el servidor.
// Se elimina cuando exista el conector definitivo (feature/conectores).
export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Sin "charset" algunos navegadores muestran mal las tildes ("respondiÃ³").
const JSON_UTF8 = { "Content-Type": "application/json; charset=utf-8" };

export async function GET(request: NextRequest) {
  const radicado = (request.nextUrl.searchParams.get("radicado") ?? "").replace(/\D/g, "");

  if (!esRadicadoValido(radicado)) {
    return NextResponse.json(
      { ok: false, error: "Envía ?radicado= con exactamente 23 dígitos" },
      { status: 400, headers: JSON_UTF8 }
    );
  }

  const inicio = Date.now();
  try {
    const resultado = await consultarRadicadoCpnu(radicado);
    return NextResponse.json({ ok: true, ...resultado }, { headers: JSON_UTF8 });
  } catch (err) {
    // No inventamos datos: el proceso queda "no consultado" y devolvemos el error real.
    const e = err instanceof CpnuError ? err : null;
    return NextResponse.json(
      {
        ok: false,
        fuente: "cpnu",
        radicado,
        estado: "no_consultado",
        error: err instanceof Error ? err.message : String(err),
        detalle: e ? { url: e.url, status: e.status ?? null, causa: e.causa ?? null } : null,
        duracionMs: Date.now() - inicio,
        region: process.env.VERCEL_REGION ?? null,
      },
      { status: 502, headers: JSON_UTF8 }
    );
  }
}
