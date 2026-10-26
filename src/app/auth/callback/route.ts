import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";

import { createClient } from "@/lib/supabase/server";
import { rutaSegura } from "@/lib/url";

/**
 * A esta ruta llegan los enlaces de los correos de Supabase
 * (confirmar cuenta, recuperar contraseña). Crea la sesión y redirige.
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const siguiente = rutaSegura(searchParams.get("siguiente"));
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;

  const supabase = await createClient();
  const { error } = code
    ? await supabase.auth.exchangeCodeForSession(code)
    : tokenHash && type
      ? await supabase.auth.verifyOtp({ token_hash: tokenHash, type })
      : { error: new Error("Enlace incompleto") };

  if (error) {
    return NextResponse.redirect(`${origin}/ingresar?error=enlace`);
  }
  return NextResponse.redirect(`${origin}${siguiente}`);
}
