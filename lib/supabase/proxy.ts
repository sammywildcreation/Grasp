import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { isSupabaseConfigured, supabaseEnv } from "./env";
import type { SupabaseClient } from "@supabase/supabase-js";
import { isStyleguideClosed, isStyleguidePath, rootDestination } from "../route-gate";
import { hadSessionCookie, loginRedirectParams } from "../auth/session-ended";

/**
 * auth-js keeps the key set in a module-level cache shared by every client in
 * the process, which is why a warm check costs single-digit milliseconds. What
 * it does not do is coalesce in-flight fetches: two requests arriving against a
 * cold cache both go out for it, and the second is slower for the contention —
 * measured at 2797ms and 5101ms for two concurrent loads of the same page.
 *
 * This lets the first caller do that work and makes the rest wait on it rather
 * than racing. Once it resolves the key set is cached globally, so every later
 * verification is local.
 *
 * It is not perfect: if the first caller has no session it returns before
 * fetching any key, leaving the cache cold for whoever follows. That costs a
 * duplicate fetch in an uncommon case rather than on every cold start.
 */
let coldStart: Promise<unknown> | null = null;

async function verifyClaims(supabase: SupabaseClient) {
  if (coldStart) {
    // Someone is already warming the cache. Wait for them, then verify our own
    // token against what is by then a local key set.
    await coldStart.catch(() => {});
    return supabase.auth.getClaims();
  }

  const inFlight = supabase.auth.getClaims();
  coldStart = inFlight;
  return inFlight;
}

/** Routes a signed-out visitor may see. Everything else needs a session. */
const PUBLIC_PATHS = ["/", "/login", "/register", "/verify", "/forgot-password", "/reset-password", "/auth/callback", "/styleguide"];

function isPublic(pathname: string) {
  return PUBLIC_PATHS.some(
    (p) => pathname === p || pathname.startsWith(`${p}/`),
  );
}

/**
 * Refreshes the auth cookie on every request and keeps signed-out visitors out
 * of the app. Runs before any page, so a protected route never renders and
 * then redirects.
 */
export async function updateSession(request: NextRequest) {
  // The style guide does not exist on a deployed site. Rewriting to a path
  // that has no route renders the app's own 404, so it is indistinguishable
  // from a page that was never there. Checked before anything else, so it
  // costs no auth round trip.
  if (isStyleguideClosed(process.env) && isStyleguidePath(request.nextUrl.pathname)) {
    const gone = request.nextUrl.clone();
    gone.pathname = "/__not-found";
    gone.search = "";
    return NextResponse.rewrite(gone, { status: 404 });
  }

  let response = NextResponse.next({ request });

  // Without configuration there is no session to refresh and nothing behind
  // the app shell can render. Send protected routes to /login, which says so,
  // rather than letting them 500 with a generic server error.
  if (!isSupabaseConfigured()) {
    // "/" is public and needs no session, so with no auth configured the landing page renders as it does for any signed-out visitor.
    if (!isPublic(request.nextUrl.pathname)) {
      const redirect = request.nextUrl.clone();
      redirect.pathname = "/login";
      redirect.search = "";
      return NextResponse.redirect(redirect);
    }
    return response;
  }

  const { url, key } = supabaseEnv();

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        for (const { name, value } of cookiesToSet) {
          request.cookies.set(name, value);
        }
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options);
        }
      },
    },
  });

  // getClaims, not getUser. Both verify the token rather than trusting the
  // cookie, but getUser asks the Auth server every single time — measured at
  // 0.8 to 4.0 seconds from Lagos to eu-west-2, on every matched request,
  // while the page itself renders in about 35ms.
  //
  // This project signs with an asymmetric ES256 key, so getClaims verifies the
  // signature locally with WebCrypto. It fetches the JWKS once and caches it
  // in-process; after that the check costs no network at all.
  //
  // If the project were ever switched to a symmetric secret, getClaims falls
  // back to calling the server and this becomes as slow as it was — so the
  // signing key is load-bearing for performance, not just for security.
  const started = performance.now();
  const { data: claims } = await verifyClaims(supabase);
  const user = claims?.claims ?? null;

  if (process.env.NODE_ENV === "development") {
    const ms = Math.round(performance.now() - started);
    if (ms > 50) {
      console.log(`[proxy] auth check ${ms}ms for ${request.nextUrl.pathname}`);
    }
  }

  const { pathname } = request.nextUrl;

  if (!user && !isPublic(pathname)) {
    const redirect = request.nextUrl.clone();
    redirect.pathname = "/login";
    // Same redirect, same `next`. The one addition: when the browser brought a session that no longer verifies, the sign-in screen
    // says so (lib/auth/session-ended.ts). A visitor with no session cookie, or one who signed out, gets the plain screen.
    const ended = hadSessionCookie(request.cookies.getAll().map((c) => c.name));
    for (const [key, value] of loginRedirectParams(pathname, ended)) redirect.searchParams.set(key, value);
    return NextResponse.redirect(redirect);
  }

  if (pathname === "/") {
    // Signed in: straight to Home, unchanged. Signed out: no redirect, the landing page renders.
    const destination = rootDestination(Boolean(user));
    if (destination) {
      const redirect = request.nextUrl.clone();
      redirect.pathname = destination;
      redirect.search = "";
      return NextResponse.redirect(redirect);
    }
  }

  if (user && (pathname === "/login" || pathname === "/register")) {
    const redirect = request.nextUrl.clone();
    redirect.pathname = "/home";
    redirect.search = "";
    return NextResponse.redirect(redirect);
  }

  return response;
}
