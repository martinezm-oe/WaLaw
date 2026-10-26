import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

import { getSupabaseEnv } from "./env";

const RUTAS_ACCESO = ["/ingresar", "/registro", "/recuperar"];

/**
 * En cada petición: refresca la sesión de Supabase y protege la app.
 *  - /app/* sin sesión → /ingresar
 *  - /ingresar o /registro con sesión → /app
 */
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });

  const env = getSupabaseEnv();
  if (!env) return response; // modo demo: sin Supabase no hay sesiones que revisar

  const supabase = createServerClient(env.url, env.anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options)
        );
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const ruta = request.nextUrl.pathname;
  const redirigir = (destino: string) => {
    const url = request.nextUrl.clone();
    url.pathname = destino;
    url.search = "";
    if (destino === "/ingresar") url.searchParams.set("siguiente", ruta + request.nextUrl.search);
    const r = NextResponse.redirect(url);
    // Conservar las cookies de sesión recién refrescadas
    response.cookies.getAll().forEach((c) => r.cookies.set(c));
    return r;
  };

  if (!user && (ruta === "/app" || ruta.startsWith("/app/"))) return redirigir("/ingresar");
  if (user && RUTAS_ACCESO.includes(ruta)) return redirigir("/app");

  return response;
}
