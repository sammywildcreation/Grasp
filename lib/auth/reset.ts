/**
 * Password reset: what a request answers, and why it never depends on whether the address has an account (11 Nov 2026).
 *
 * THE RULE: asking for a reset gives the same answer for an address that has an account and one that does not, so nobody can use this
 * form to find out who is registered. Supabase already answers "ok" for an unknown address and sends nothing; the rest of the rule is ours:
 * any answer GoTrue gives that could differ by account is treated as "sent". That includes its per-address rate limit and any
 * refusal or sending failure, because each of those is only ever produced for an address that exists. Only a request that never
 * reached Supabase at all (the network) is told apart, because that says nothing about the address.
 *
 * The cost, stated: a real sending failure for an existing address reads as "a link is on its way" and is only visible in the server log.
 * The alternative leaks which addresses are registered, which is worse.
 */

export type ResetOutcome = "sent" | "unreachable";

type ResetError = { message?: string; name?: string; status?: number } | null;
export type ResetClient = {
  auth: { resetPasswordForEmail(email: string): Promise<{ error: ResetError }> };
};

/** A syntactically plausible address. The browser's own check runs first; this only keeps nonsense away from the mail path. */
export const looksLikeEmail = (s: string): boolean => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);

/** The auth client's own wording for "the request never got an answer". */
function neverArrived(error: NonNullable<ResetError>): boolean {
  return error.name === "AuthRetryableFetchError" || error.status === 0;
}

export async function requestPasswordReset(
  client: ResetClient,
  rawEmail: string,
  log: (line: string) => void = () => {},
): Promise<ResetOutcome> {
  const email = rawEmail.trim().toLowerCase();
  // A typo is the same answer too: there is nothing to say about an address we did not try.
  if (!looksLikeEmail(email)) return "sent";
  let result: { error: ResetError };
  try {
    result = await client.auth.resetPasswordForEmail(email);
  } catch {
    return "unreachable";
  }
  if (result.error) {
    if (neverArrived(result.error)) return "unreachable";
    // Never the address, never the message verbatim to the reader: the log is where a real failure is found.
    log(`reset request refused by auth (status ${result.error.status ?? "?"}, ${result.error.name ?? "error"})`);
  }
  return "sent";
}

/** Words (MINE unless marked; the frames carry the headings and the form lines, not the confirmation or the failures). */
export const resetCopy = {
  // Forgot password, 380:10943.
  forgotTitle: "Forgot Password",
  forgotBody: "Please enter your email address to request a password reset.",
  forgotSubmit: "Continue",
  back: "Back to login",
  // After a request: MINE. The same words for every address.
  sentTitle: "Check your email",
  sentBody: "If that address has an account, a link is on its way.",
  sentHint: "The link works once and only for a short time.",
  unreachable: "We couldn't reach the server. Check your connection and try again.",
  // Create new password, 380:11112.
  newTitle: "Create New Password",
  newBody: "Please enter a new password by combining letters and numbers",
  newSubmit: "Submit",
  mismatch: "Passwords do not match.",
  // Reset link expired, 5647:8284. The body is MINE: the frame says links last 30 minutes, which is not true of this project's email expiry,
  // and does not cover a link that was already used (the server cannot tell the two apart).
  expiredTitle: "This link has expired",
  expiredBody: "Reset links only work once, and only for a short time. Ask for a new one and we will email it straight away.",
  expiredSubmit: "Send a new link",
} as const;
