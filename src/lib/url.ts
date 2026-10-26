import { headers } from "next/headers";

/** URL pública de la app (para enlaces en correos y redirecciones de Supabase). */
export async function urlBase() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  if (host) {
    const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
    return `${proto}://${host}`;
  }
  return process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
}

/** Solo permite redirigir a rutas internas (evita enviar al usuario a otro sitio). */
export function rutaSegura(siguiente: string | null | undefined, porDefecto = "/app") {
  if (!siguiente || !siguiente.startsWith("/") || siguiente.startsWith("//")) return porDefecto;
  return siguiente;
}
