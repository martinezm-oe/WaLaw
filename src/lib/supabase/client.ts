import { createBrowserClient } from "@supabase/ssr";

import { requireEnv } from "./env";

/** Cliente de Supabase para componentes que corren en el navegador. */
export function createClient() {
  const { url, anonKey } = requireEnv();
  return createBrowserClient(url, anonKey);
}
