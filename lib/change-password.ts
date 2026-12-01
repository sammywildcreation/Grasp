import { passwordOk } from "./password-rules";

/**
 * Changing a password from Settings (1 Dec 2026). The decisions, with the auth client passed in so they are tested without a network:
 *
 *   1. the new password follows THE rule (`lib/password-rules.ts`) and matches its confirmation;
 *   2. the CURRENT password is verified with a real sign-in, because Supabase's `updateUser` does not check it (the field would be decoration), and
 *      "Require current password when updating" in the dashboard stays OFF (it would break the reset flow, which has no current password to give);
 *   3. only then is the password set, and every OTHER session is ended (`signOut({ scope: "others" })`, as the reset flow does), and the screen says so.
 *
 * Never the raw error: every outcome is one of these codes and the words are in `CHANGE_PASSWORD_COPY`.
 */
export type ChangeOutcome =
  /** `othersSignedOut` is true only when the other sessions really were ended: the screen says so only then. */
  | { ok: true; othersSignedOut: boolean }
  | { ok: false; error: "wrong_current" | "rule" | "mismatch" | "same" | "signed_out" | "unreachable" | "failed" };

export type AuthLike = {
  auth: {
    signInWithPassword(args: { email: string; password: string }): Promise<{ error: AuthErr }>;
    updateUser(args: { password: string }): Promise<{ error: AuthErr }>;
    signOut(args: { scope: "others" }): Promise<{ error: AuthErr }>;
  };
};
type AuthErr = { message?: string; name?: string; status?: number; code?: string } | null;

/** The auth client's own signal for "the request never got an answer". */
function neverArrived(e: NonNullable<AuthErr>): boolean {
  return e.name === "AuthRetryableFetchError" || e.status === 0;
}

export async function changePassword(
  client: AuthLike,
  input: { email: string | null; current: string; next: string; confirm: string },
  log: (line: string) => void = () => {},
): Promise<ChangeOutcome> {
  if (!input.email) return { ok: false, error: "signed_out" };
  if (typeof input.current !== "string" || input.current === "") return { ok: false, error: "wrong_current" };
  if (input.next !== input.confirm) return { ok: false, error: "mismatch" };
  if (!passwordOk(input.next)) return { ok: false, error: "rule" };

  try {
    // 1. Is it really theirs? A wrong password is an HTTP answer (400, invalid credentials); no answer at all is the connection.
    const check = await client.auth.signInWithPassword({ email: input.email, password: input.current });
    if (check.error) {
      if (neverArrived(check.error)) return { ok: false, error: "unreachable" };
      // Rate limited or any other refusal is not "wrong password" and is not claimed to be.
      if (check.error.status === 429 || (check.error.status ?? 0) >= 500) {
        log(`password check refused by auth (status ${check.error.status})`);
        return { ok: false, error: "failed" };
      }
      return { ok: false, error: "wrong_current" };
    }
    if (input.current === input.next) return { ok: false, error: "same" };

    // 2. Set it.
    const set = await client.auth.updateUser({ password: input.next });
    if (set.error) {
      if (neverArrived(set.error)) return { ok: false, error: "unreachable" };
      const code = set.error.code ?? "";
      if (code === "same_password") return { ok: false, error: "same" };
      if (code === "weak_password") return { ok: false, error: "rule" };
      if (set.error.status === 401 || set.error.status === 403) return { ok: false, error: "signed_out" };
      log(`password update refused by auth (status ${set.error.status ?? "?"}, ${code || set.error.name || "error"})`);
      return { ok: false, error: "failed" };
    }
  } catch {
    return { ok: false, error: "unreachable" };
  }

  // 3. The password is changed. Ending the other sessions is best effort and never turns a changed password into a failure: it is logged, and the
  // person is told the truth by what the screen can know (it says other devices were signed out only when they were).
  let others = true;
  try {
    const out = await client.auth.signOut({ scope: "others" });
    if (out.error) {
      others = false;
      log(`signing out other sessions failed (status ${out.error.status ?? "?"})`);
    }
  } catch {
    others = false;
    log("signing out other sessions failed (threw)");
  }
  return { ok: true, othersSignedOut: others };
}

export const CHANGE_PASSWORD_COPY = {
  title: "Change Password",
  line: "Update password for enhanced account security.",
  current: "Current Password",
  next: "New Password",
  confirm: "Confirm New Password",
  edit: "Edit",
  discard: "Discard",
  save: "Save Changes",
  saving: "Saving…",
  /** The success line (Sam: it says plainly that other devices were signed out). */
  done: "Password changed. You've been signed out on your other devices.",
  /** If ending the other sessions failed, the line does not claim it. */
  doneOthersKept: "Password changed.",
  wrongCurrent: "That isn't your current password.",
  mismatch: "The new passwords don't match.",
  same: "Your new password has to be different from your current one.",
  rule: "That password doesn't meet the rules below.",
  signedOut: "You've been signed out. Sign in again to change your password.",
  unreachable: "We couldn't reach the server. Check your connection and try again.",
  failed: "Couldn't change your password. Try again.",
  /** Where the Edit row would be for an account with no password. */
  // Sam's sentence (1 Dec 2026). It does not say "forgot" in its own words about someone who never had a password: the link is the name of the page's button.
  googleOnlyBefore: "You sign in with Google, so there's no password to change. You can set one from the sign-in page using ",
  googleOnlyLink: "Forgot password",
  googleOnlyAfter: ".",
  /** The database could not say whether there is a password: the section says so and shows no form, rather than guess. Mine, flagged. */
  cannotTell: "Couldn't check how you sign in. Reload the page to try again.",
} as const;

export function changeMessage(error: Extract<ChangeOutcome, { ok: false }>["error"]): string {
  const c = CHANGE_PASSWORD_COPY;
  switch (error) {
    case "wrong_current": return c.wrongCurrent;
    case "mismatch": return c.mismatch;
    case "same": return c.same;
    case "rule": return c.rule;
    case "signed_out": return c.signedOut;
    case "unreachable": return c.unreachable;
    default: return c.failed;
  }
}
