/**
 * Password reset: what a request answers, and why it never depends on whether the address has an account (11 Nov 2026).
 *
 * THE RULE: asking for a reset gives the same answer for an address that has an account and one that does not, so nobody can use this
 * form to find out who is registered. Supabase already answers "ok" for an unknown address and sends nothing; the rest of the rule is ours:
 * any answer GoTrue gives that could differ by account is treated as "sent". That includes its per-address rate limit and any
 * refusal or sending failure, because each of those is only ever produced for an address that exists. Only a request that never
 * reached Supabase at all (the network) is told apart, because that says nothing about the address.
 *
 * The cost, stated: a real sending failure for an existing address reads as "a code is on its way" and is only visible in the server log.
 * The alternative leaks which addresses are registered, which is worse.
 */

import { PASSWORD_SENTENCE } from "../password-rules";

export type ResetOutcome = "sent" | "unreachable";

/**
 * RESET BY CODE (12 Nov 2026, Sam's ruling): the email carries a six-digit code, as signup does, not a link. A link often opens inside the mail
 * app's own browser on a phone, where the person is not signed in; a code does not care which app they are in, and one mechanism for both
 * email checks is coherent. The code is checked with `verifyOtp(type: recovery)`; GoTrue spends it on the first success, so a used code
 * fails like a wrong one. A WRONG code, an EXPIRED code, a USED code and a code for an address with NO ACCOUNT all fail the same way and are
 * answered the same way ("invalid"), so the code screen cannot be used to learn who is registered either.
 */
export type CodeOutcome = "ok" | "invalid" | "unreachable";

export const CODE_LENGTH = 6;

export type CodeClient = {
  auth: {
    verifyOtp(args: { email: string; token: string; type: "recovery" }): Promise<{ error: ResetError }>;
  };
};

/** Checks a reset code. Anything that is not a six-digit code is "invalid" without asking the server (the same answer a wrong code gets). */
export async function checkResetCode(client: CodeClient, rawEmail: string, rawCode: string): Promise<CodeOutcome> {
  const email = rawEmail.trim().toLowerCase();
  const token = rawCode.replace(/\s+/g, "");
  if (!looksLikeEmail(email) || !/^\d{6}$/.test(token)) return "invalid";
  try {
    const { error } = await client.auth.verifyOtp({ email, token, type: "recovery" });
    if (!error) return "ok";
    return neverArrived(error) ? "unreachable" : "invalid";
  } catch {
    return "unreachable";
  }
}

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

/** Words (MINE unless marked; the frames carry the headings and the form lines, not the code screen or the failures). */
export const resetCopy = {
  // Forgot password, 380:10943.
  forgotTitle: "Forgot Password",
  forgotBody: "Please enter your email address to request a password reset.",
  forgotSubmit: "Continue",
  back: "Back to login",
  // The code screen: MINE. The same words for every address, whether or not it has an account.
  codeTitle: "Check your email",
  codeBody: "If that address has an account, a 6-digit code is on its way. It only works once, and only for a short time.",
  // A wrong, expired or already-used code cannot be told apart (GoTrue answers them identically), and none of them is the reader's fault.
  // This is what Sam's "Reset link expired" frame (5647:8284) became. MINE.
  codeWrong: "That code isn't right, or it has expired.",
  codeResent: "If that address has an account, a new code is on its way.",
  unreachable: "We couldn't reach the server. Check your connection and try again.",
  // Create new password, 380:11112.
  newTitle: "Create New Password",
  // The rule, as the three-to-four lines Change Password shows (`lib/password-rules.ts`), so the reset screen and the form cannot say different things.
  newBody: PASSWORD_SENTENCE,
  newSubmit: "Submit",
  mismatch: "Passwords do not match.",
  rule: PASSWORD_SENTENCE,
  // The session that the code opened is gone before the new password was saved (MINE).
  timedOut: "This reset took too long and has to start again. Ask for a new code and we will email it straight away.",
  timedOutAction: "Send a new code",
} as const;
