/**
 * What an auth refusal says to a person (1 Dec 2026). THE STANDING RULE, from the upload work: **raw error text never reaches the screen; it goes to the console.**
 * Supabase's own sentences ("Error sending confirmation email", "Invalid login credentials", "User already registered") are the server's words, not ours, and
 * they changed under us once already. Every refusal from sign-in, sign-up, resend and the new-password step is now sorted here into one of our sentences, and the
 * original is logged (`logAuthError`).
 *
 * HOW IT IS SORTED: by the error's CODE and HTTP status, which are what GoTrue documents and what the SDK's `ErrorCode` union lists, never by matching its message
 * text. **One exception, deliberate and narrow:** a 5xx on sign-up or resend whose message names the confirmation email is the mail failing ("Error sending
 * confirmation email": the sentence Sam saw), and GoTrue gives it the same generic `unexpected_failure` code as any other server error, so the message is the only thing
 * that tells it apart. Any other 5xx is "something went wrong on our side".
 *
 * Not every code the SDK lists is given a sentence: only the ones a person at these four screens can really meet. Anything else gets the screen's generic line
 * ("Couldn't sign you in. Try again."), which is true whatever the cause was. Nothing here reveals more than the raw text did (a sign-up for an address that already
 * has an account said so before); the password rule is the one rule (`lib/password-rules.ts`).
 */
import { PASSWORD_SENTENCE } from "../password-rules";

export type AuthContext = "signIn" | "signUp" | "resend" | "newPassword";
export type AuthFailure = { message?: string; name?: string; status?: number; code?: string } | null | undefined;

export const AUTH_ERROR_COPY = {
  unreachable: "We couldn't reach the server. Check your connection and try again.",
  rateLimited: "Too many attempts. Wait a few minutes and try again.",
  server: "Something went wrong on our side. Try again in a moment.",
  signIn: {
    wrongCredentials: "That email or password isn't right.",
    notConfirmed: "Your email isn't confirmed yet. Check your inbox for the code we sent.",
    generic: "Couldn't sign you in. Try again.",
  },
  signUp: {
    exists: "An account with that email already exists. Try signing in.",
    badEmail: "That email address doesn't look right.",
    cannotSend: "We can't send a confirmation email to that address right now. Try another one.",
    mailFailed: "We couldn't send your confirmation email. Try again in a moment.",
    generic: "Couldn't create your account. Try again.",
  },
  resend: {
    mailFailed: "We couldn't send a new code. Try again in a moment.",
    generic: "Couldn't send a new code. Try again.",
  },
  newPassword: {
    same: "Your new password has to be different from your current one.",
    generic: "Couldn't set your new password. Try again.",
  },
} as const;

const codeOf = (e: AuthFailure) => (e?.code ?? "").toString();
const statusOf = (e: AuthFailure) => (typeof e?.status === "number" ? e.status : null);

/** The auth client's own signal for "the request never got an answer". */
export function isUnreachable(e: AuthFailure): boolean {
  return e?.name === "AuthRetryableFetchError" || e?.status === 0;
}

/** Refusals that are routine and not worth a log line (a wrong password is not an incident). */
export function isRoutine(e: AuthFailure): boolean {
  const c = codeOf(e);
  return c === "invalid_credentials" || c === "email_not_confirmed";
}

/** A 5xx whose message names the confirmation email: the mail failing. See the header for why this one message is read. */
function isMailFailure(e: AuthFailure): boolean {
  const s = statusOf(e);
  return s !== null && s >= 500 && /confirmation e-?mail|sending .*e-?mail/i.test(e?.message ?? "");
}

export function authErrorMessage(context: AuthContext, error: AuthFailure): string {
  const c = AUTH_ERROR_COPY;
  const code = codeOf(error);
  const status = statusOf(error);
  if (isUnreachable(error)) return c.unreachable;
  if (code === "over_request_rate_limit" || code === "over_email_send_rate_limit" || status === 429) return c.rateLimited;
  switch (context) {
    case "signIn":
      if (code === "invalid_credentials") return c.signIn.wrongCredentials;
      if (code === "email_not_confirmed") return c.signIn.notConfirmed;
      break;
    case "signUp":
      if (code === "user_already_exists" || code === "email_exists") return c.signUp.exists;
      if (code === "weak_password") return PASSWORD_SENTENCE;
      if (code === "email_address_invalid") return c.signUp.badEmail;
      if (code === "email_address_not_authorized") return c.signUp.cannotSend;
      if (isMailFailure(error)) return c.signUp.mailFailed;
      break;
    case "resend":
      if (isMailFailure(error)) return c.resend.mailFailed;
      break;
    case "newPassword":
      if (code === "same_password") return c.newPassword.same;
      if (code === "weak_password") return PASSWORD_SENTENCE;
      break;
  }
  if (status !== null && status >= 500) return c.server;
  return c[context].generic;
}

/**
 * The original, for the server's console: what the screen no longer shows. Context, status, code, name and the message GoTrue wrote. Never the address or the password
 * (neither is passed in). Routine refusals (a wrong password, an unconfirmed email) are not logged.
 */
export function logAuthError(context: AuthContext, error: AuthFailure, log: (line: string) => void = (l) => console.error(l)): void {
  if (!error || isRoutine(error)) return;
  log(`[auth] ${context} refused: status=${statusOf(error) ?? "?"} code=${codeOf(error) || "?"} name=${error.name ?? "?"} message=${JSON.stringify(error.message ?? "")}`);
}
