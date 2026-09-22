import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { supabaseEnv } from "./env";

/**
 * Server-side client, for Server Components, Server Actions and route
 * handlers. Reads and writes the auth cookies through Next's cookie store.
 *
 * In a Server Component the cookie store is read-only, so setAll throws and is
 * swallowed; the middleware is what actually refreshes the session cookie on
 * every request.
 */
export async function createClient() {
  // cookies() first: it is what marks the render dynamic. Checking config
  // before it would throw during static generation instead.
  const cookieStore = await cookies();
  const { url, key } = supabaseEnv();

  return createServerClient(url, key, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Called from a Server Component. The middleware refreshes the
          // session instead, so this is safe to ignore.
        }
      },
    },
  });
}
