import { createClient, type SupabaseClient } from "jsr:@supabase/supabase-js@2";

/**
 * A client acting as the caller. RLS applies, so it can only see what that
 * user could see — which is how ownership is checked here. There is no
 * hand-written "is this yours" branch to get wrong.
 */
export function callerClient(authHeader: string): SupabaseClient {
  return createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_ANON_KEY")!,
    { global: { headers: { Authorization: authHeader } } },
  );
}

/**
 * A client that bypasses RLS, for the writes the job has to make on the user's
 * behalf. Only ever used after the caller client has already proven the user
 * owns the row.
 */
export function serviceClient(): SupabaseClient {
  return createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { persistSession: false } },
  );
}

export const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, "Content-Type": "application/json" },
  });
}
