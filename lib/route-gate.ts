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
 * What `/` does (Sam, 7 Dec 2026). The root is the landing page for anyone without a session (a deployment with no auth
 * configured included: the page needs nothing from a session). A signed-in visitor goes straight to Home, as they always
 * have. `null` means "render the page, no redirect".
 */
export function rootDestination(signedIn: boolean): "/home" | null {
  return signedIn ? "/home" : null;
}
