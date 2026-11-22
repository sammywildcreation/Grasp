/**
 * Saying WHY a signed-out visitor was sent to /login (22 Nov 2026), from the frame "Session expired" (light `5647:8656`, dark `5656:9025`).
 *
 * The redirect itself is unchanged: `proxy` still sends a request with no valid session to `/login?next=<the page it wanted>`, and
 * signing in still returns the person there. The only addition is a second query value on that same address when the browser arrived
 * WITH a session cookie that no longer verifies, which is the one case where "you've been signed out" is a fact about this person and
 * not just the state of a first-time visitor. Someone who never signed in, or who signed out themselves (that clears the cookie),
 * gets the plain sign-in screen, exactly as before.
 *
 * What the cookie can and cannot say, plainly: it says there WAS a session. It cannot say the session ended because the person was
 * away. A session also ends when it is revoked (a password reset signs every other session out on purpose) and when the Auth service
 * cannot be reached to refresh it, and all of those look the same from here. The frame's sentence says "away long enough"; that is
 * the design's wording and is used as drawn, and it is not always true. See the note in CLAUDE.md.
 *
 * The flag rides in the URL, so anyone can type it and see the screen. The screen shows a message and one link to the sign-in form, and
 * reveals nothing, so that is harmless; it also means a stale bookmark can show it to someone who is not signed in.
 */
export const SESSION_ENDED_PARAM = "session";
export const SESSION_ENDED_VALUE = "ended";

/**
 * Whether the request carried a Supabase auth cookie: `sb-<project>-auth-token`, or its numbered chunks `sb-<project>-auth-token.0`
 * when the value is large. The PKCE `…-auth-token-code-verifier` cookie is not a session and does not count.
 */
export function hadSessionCookie(cookieNames: Iterable<string>): boolean {
  for (const name of cookieNames) {
    if (/^sb-.+-auth-token(\.\d+)?$/.test(name)) return true;
  }
  return false;
}

/** The query values for the sign-in address. `next` is the page that was asked for; `ended` is true only when a session existed and failed. */
export function loginRedirectParams(pathname: string, ended: boolean): [string, string][] {
  const params: [string, string][] = [["next", pathname]];
  if (ended) params.push([SESSION_ENDED_PARAM, SESSION_ENDED_VALUE]);
  return params;
}

export function isSessionEnded(value: unknown): boolean {
  return value === SESSION_ENDED_VALUE;
}
