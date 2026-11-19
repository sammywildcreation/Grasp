/**
 * Two decisions the proxy makes about routes that are not "is there a session".
 * Pure, so they are tested without a request.
 */

/**
 * The style guide is a development tool: it renders made-up data and nothing in
 * it is a product screen. It is closed on Vercel (production and preview alike,
 * `VERCEL` is set on both) and open everywhere else, so `next dev`, a local
 * `next start` and the check scripts that drive it all keep working. Keyed on
 * the host rather than NODE_ENV on purpose: NODE_ENV is "production" in a local
 * build too, which would have shut it for the scripts.
 */
export function isStyleguideClosed(env: Record<string, string | undefined>): boolean {
  return Boolean(env.VERCEL);
}

export function isStyleguidePath(pathname: string): boolean {
  return pathname === "/styleguide" || pathname.startsWith("/styleguide/");
}

/**
 * Where `/` sends a visitor. The root has no page of its own: a signed-in
 * visitor goes to Home, anyone else (including a deployment with no auth
 * configured) goes to the sign-in screen.
 */
export function rootDestination(signedIn: boolean): "/home" | "/login" {
  return signedIn ? "/home" : "/login";
}
