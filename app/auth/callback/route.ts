import { NextResponse, type NextRequest } from "next/server";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { finishOAuth, originFromHeaders } from "@/lib/auth/oauth";

/**
 * Where Supabase sends the browser back after Google (the redirect URL registered in Supabase's allow-list: `/auth/callback`).
 * It swaps the one-time code for a session (PKCE: the verifier cookie was set when the button was pressed) and sends the person on.
 * Every decision lives in `lib/auth/oauth.ts`; this is the part that touches the request and the cookies.
 */
export async function GET(request: NextRequest) {
  const q = request.nextUrl.searchParams;
  const landing = await finishOAuth(
    { code: q.get("code"), error: q.get("error"), from: q.get("from"), next: q.get("next") },
    async (code) => {
      const supabase = await createClient();
      return supabase.auth.exchangeCodeForSession(code);
    },
  );

  // Never log the code, the tokens or the person: the outcome is enough to diagnose from.
  if (landing.outcome === "failed") console.warn(`[oauth] callback failed (${q.get("error") ?? "exchange"}, ${q.get("error_code") ?? "no code"})`);

  if (landing.outcome === "signed_in") revalidatePath("/", "layout");
  const origin = originFromHeaders((n) => request.headers.get(n));
  return NextResponse.redirect(new URL(landing.path, origin));
}
