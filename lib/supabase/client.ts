import { createBrowserClient } from "@supabase/ssr";
import { supabaseEnv } from "./env";

/** Browser-side client. Only for genuine client components. */
export function createClient() {
  const { url, key } = supabaseEnv();
  return createBrowserClient(url, key);
}
