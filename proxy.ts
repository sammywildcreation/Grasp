import type { NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/proxy";

/**
 * Next 16 renamed the middleware file convention to proxy. The behaviour is
 * the same: this runs before every matched request, so a protected route never
 * renders and then redirects.
 */
export function proxy(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  matcher: [
    // Everything except Next's own routes and static files.
    //
    // _next in full, not just _next/static and _next/image: webpack-hmr and
    // the RSC chunk routes were matching, so the auth check ran on every hot
    // reload and every code chunk. Those are not navigations and carry no
    // session decision.
    "/((?!_next/|favicon.ico|icons/|brand/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|woff2|ico|txt)$).*)",
  ],
};
