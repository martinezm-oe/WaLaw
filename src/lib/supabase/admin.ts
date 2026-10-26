import "server-only";

import { createClient } from "@supabase/supabase-js";

import { requireEnv } from "./env";

/**
 * Cliente con la llave de servicio: se salta RLS.
 * SOLO para el robot diario y tareas internas del servidor. Nunca importarlo en el navegador.
 */
export function createAdminClient() {
  const { url } = requireEnv();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceKey) {
    throw new Error("Falta SUPABASE_SERVICE_ROLE_KEY en las variables de entorno");
  }
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
