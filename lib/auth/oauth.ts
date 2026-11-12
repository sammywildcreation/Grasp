/**
 * Sign in with Google (12 Nov 2026): the decisions, kept apart from the route that carries them out so each one can be tested with plain
 * values and no browser.
 *
 * THE ROUTE IS `/auth/callback`. Supabase redirects the browser there after Google, carrying either `code` (a PKCE code to swap for a
 * session) or `error`. THAT PATH MUST BE IN SUPABASE'S REDIRECT-URL ALLOW-LIST for every origin the app runs on (localhost is already
 * covered by `http://localhost:3000/**`; production needs `https://<its domain>/auth/callback`, or a `/**` pattern). A redirect to a
 * URL outside the list is not followed: Supabase falls back to the Site URL and the sign-in looks like it did nothing.
 *
 * WHAT THE PERSON SEES, by outcome:
 *  - signed in: Home (or the page they were sent to the sign-in screen from);
 *  - CANCELLED at Google's screen (`error=access_denied`): back on the screen they started from, with NOTHING said. They pressed the
 *    button that means "no": that is an answer, not a fault, and any sentence would make it read like one;
 *  - anything else that went wrong (Google or Supabase errored, the code would not exchange): back on that screen with one honest line.
 */

export type OAuthFrom = "login" | "register";

export const CALLBACK_PATH = "/auth/callback";

/** Where the sign-in started, so a cancel or a failure returns to the screen the person was on. Anything but "register" is the sign-in. */
export function cleanFrom(value: unknown): OAuthFrom {
  return value === "register" ? "register" : "login";
}

/** A path inside this app, or nothing. A value that could leave the site (`//evil.com`, `/\evil.com`, `https://…`) is never followed. */
export function safeNext(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  if (!value.startsWith("/")) return undefined;
  if (value.startsWith("//") || value.startsWith("/\\")) return undefined;
  if (/[\u0000-\u001f]/.test(value)) return undefined;
  return value;
}

/** The origin the app is being served from, as the browser sees it (behind a proxy the forwarded headers say so). */
export function originFromHeaders(get: (name: string) => string | null | undefined): string {
  const host = (get("x-forwarded-host") ?? get("host") ?? "localhost:3000").split(",")[0].trim();
  const forwarded = get("x-forwarded-proto")?.split(",")[0].trim();
  const local = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host);
  const proto = forwarded === "http" || forwarded === "https" ? forwarded : local ? "http" : "https";
  return `${proto}://${host}`;
}

/** Where Supabase sends the browser back after Google. `from` and `next` ride along so the callback can return to the right place. */
export function callbackUrl(origin: string, from: OAuthFrom, next?: string): string {
  const url = new URL(CALLBACK_PATH, origin);
  url.searchParams.set("from", from);
  const n = safeNext(next);
  if (n) url.searchParams.set("next", n);
  return url.toString();
}

export type CallbackParams = { code?: string | null; error?: string | null; from?: string | null; next?: string | null };

export type OAuthOutcome = "signed_in" | "cancelled" | "failed" | "nothing";

/** Where to send the browser, and why. `failed` carries `?oauth=failed` so the screen can say so; `cancelled` carries nothing at all. */
export type Landing = { path: string; outcome: OAuthOutcome };

/** The quiet-failure marker the sign-in and register screens read. */
export const FAILED_PARAM = "oauth";
export const FAILED_VALUE = "failed";

function screenPath(from: OAuthFrom, next: string | undefined, failed: boolean): string {
  const q = new URLSearchParams();
  if (failed) q.set(FAILED_PARAM, FAILED_VALUE);
  if (next) q.set("next", next);
  const s = q.toString();
  return `/${from}${s ? `?${s}` : ""}`;
}

export async function finishOAuth(
  params: CallbackParams,
  exchange: (code: string) => Promise<{ error: unknown } | void>,
): Promise<Landing> {
  const from = cleanFrom(params.from);
  const next = safeNext(params.next);

  if (params.error) {
    // Google returns `access_denied` when the person presses Cancel or Deny. Every other error is something that broke.
    if (params.error === "access_denied") return { path: screenPath(from, next, false), outcome: "cancelled" };
    return { path: screenPath(from, next, true), outcome: "failed" };
  }

  // Someone opened the callback address by hand: there is nothing to finish and nothing to blame.
  if (!params.code) return { path: "/login", outcome: "nothing" };

  try {
    const result = await exchange(params.code);
    if (result && result.error) return { path: screenPath(from, next, true), outcome: "failed" };
  } catch {
    return { path: screenPath(from, next, true), outcome: "failed" };
  }
  return { path: next ?? "/home", outcome: "signed_in" };
}

/** The line shown when the round trip failed. MINE, flagged: the frames draw no failure for it. */
export const oauthCopy = {
  failed: "Google sign-in didn't finish. Try again, or use your email.",
};
