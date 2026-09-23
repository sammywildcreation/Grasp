import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { isSupabaseConfigured, supabaseEnv } from "./env";

/** Routes a signed-out visitor may see. Everything else needs a session. */
const PUBLIC_PATHS = ["/", "/login", "/register", "/verify", "/styleguide"];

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
  let response = NextResponse.next({ request });

  // Without configuration there is no session to refresh and nothing behind
  // the app shell can render. Send protected routes to /login, which says so,
  // rather than letting them 500 with a generic server error.
  if (!isSupabaseConfigured()) {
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
  const { data: claims } = await supabase.auth.getClaims();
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
    redirect.searchParams.set("next", pathname);
    return NextResponse.redirect(redirect);
  }

  if (user && (pathname === "/login" || pathname === "/register")) {
    const redirect = request.nextUrl.clone();
    redirect.pathname = "/home";
    redirect.search = "";
    return NextResponse.redirect(redirect);
  }

  return response;
}
