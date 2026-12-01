"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { callbackUrl, cleanFrom, originFromHeaders, safeNext, FAILED_PARAM, FAILED_VALUE } from "@/lib/auth/oauth";
import { clipName } from "@/lib/profile";
import { PASSWORD_SENTENCE, passwordOk } from "@/lib/password-rules";
import { authErrorMessage, logAuthError, type AuthContext, type AuthFailure } from "@/lib/auth/auth-errors";
import { checkResetCode, requestPasswordReset, resetCopy } from "@/lib/auth/reset";

export type AuthState = { error?: string; verified?: true; sent?: true } | undefined;

/**
 * A refusal from Supabase Auth, as a sentence of OURS. The raw text never reaches the screen (the standing rule from the upload work); the original goes to the
 * server's console. `lib/auth/auth-errors.ts` holds the sorting and every sentence.
 */
function failure(context: AuthContext, error: AuthFailure): string {
  logAuthError(context, error);
  return authErrorMessage(context, error);
}

export async function signIn(
  _prev: AuthState,
  formData: FormData,
): Promise<AuthState> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  // The page to return to, if it is a path inside this app. `safeNext` is the one validator (the Google callback uses it too): a value
  // that could leave the site (`//evil.com`, `/\evil.com`, `https://…`) is never followed, and the person lands on Home instead.
  const next = safeNext(formData.get("next")) ?? "/home";

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });

  if (error) {
    // An unconfirmed account is not a failure, it is an unfinished signup.
    if (error.code === "email_not_confirmed") {
      redirect(`/verify?email=${encodeURIComponent(email)}`);
    }
    return { error: failure("signIn", error) };
  }

  revalidatePath("/", "layout");
  redirect(next);
}

export async function signUp(
  _prev: AuthState,
  formData: FormData,
): Promise<AuthState> {
  // Cut to the name cap rather than refused: a signup must never fail over a name (the box already stops typing at the cap; this is for a form posted by hand).
  const fullName = clipName(formData.get("fullName"));
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirmPassword") ?? "");

  if (password !== confirm) {
    return { error: "Passwords do not match." };
  }
  // The one password rule (`lib/password-rules.ts`), the same as the server's own setting and the other two places that take a new password.
  if (!passwordOk(password)) return { error: PASSWORD_SENTENCE };

  const supabase = await createClient();
  const { error } = await supabase.auth.signUp({
    email,
    password,
    // Metadata is the transport, not the store: a trigger on auth.users reads
    // full_name out of it and writes the profiles row, which is what the app
    // reads back. signUp has no other way to pass a value through.
    options: { data: { full_name: fullName } },
  });

  if (error) return { error: failure("signUp", error) };

  redirect(`/verify?email=${encodeURIComponent(email)}`);
}

export async function verifyOtp(
  _prev: AuthState,
  formData: FormData,
): Promise<AuthState> {
  const email = String(formData.get("email") ?? "").trim();
  const token = String(formData.get("token") ?? "").trim();

  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({
    email,
    token,
    type: "email",
  });

  if (error) {
    // GoTrue cannot tell an expired code from a wrong one. Every failure comes
    // back identically — code `otp_expired`, message "Token has expired or is
    // invalid", HTTP 403 — and the SDK's ErrorCode union has no invalid-token
    // member at all. Verified against this project with a wrong 6-digit code,
    // a wrong 8-digit code and a non-numeric token: all three responses were
    // byte-identical.
    //
    // So this shows the invalid state, which is true either way. The expired
    // screen would be worse when wrong: it tells someone their code is dead
    // and to request another, which throws away a code that may be perfectly
    // good and costs them another email round trip.
    //
    // Distinguishing them needs our own clock, not the API's answer — we know
    // when we sent the code and the expiry is a fixed 600s. That is a real
    // option, and it is Sam's call.
    return { error: "invalid" };
  }

  revalidatePath("/", "layout");
  redirect("/home");
}

export async function resendOtp(
  _prev: AuthState,
  formData: FormData,
): Promise<AuthState> {
  const email = String(formData.get("email") ?? "").trim();

  const supabase = await createClient();
  const { error } = await supabase.auth.resend({ type: "signup", email });

  if (error) return { error: failure("resend", error) };
  return { error: undefined };
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  revalidatePath("/", "layout");
  redirect("/login");
}

export type ResetRequestState = { sent?: true; email?: string; error?: "unreachable" } | undefined;

/**
 * Asking for a reset code. The answer is the same for an address with an account and one without (`lib/auth/reset.ts`), and the mail goes
 * through Supabase Auth, the same path as the signup code. The echoed address is only what the person typed, so the code screen can say
 * where it was sent and send it back with the code; nothing about the account is learned from it.
 */
export async function requestReset(
  _prev: ResetRequestState,
  formData: FormData,
): Promise<ResetRequestState> {
  const email = String(formData.get("email") ?? "").trim();
  const supabase = await createClient();
  const outcome = await requestPasswordReset(supabase, email, (line) => console.warn(`[reset] ${line}`));
  return outcome === "sent" ? { sent: true, email } : { error: "unreachable" };
}

/** "Send it again" on the code screen: the same request, the same answer for every address. */
export async function resendResetCode(
  _prev: AuthState,
  formData: FormData,
): Promise<AuthState> {
  const email = String(formData.get("email") ?? "").trim();
  const supabase = await createClient();
  const outcome = await requestPasswordReset(supabase, email, (line) => console.warn(`[reset] ${line}`));
  return outcome === "sent" ? { sent: true } : { error: resetCopy.unreachable };
}

/**
 * Checking the code. On success the code is SPENT and the person holds a session (it proved they own the address); the screen then asks for
 * the new password. A wrong, expired, used or never-issued code all answer "invalid": they cannot be told apart and none is the reader's fault.
 */
export async function verifyResetCode(
  _prev: AuthState,
  formData: FormData,
): Promise<AuthState> {
  const email = String(formData.get("email") ?? "");
  const token = String(formData.get("token") ?? "");
  const supabase = await createClient();
  const outcome = await checkResetCode(supabase, email, token);
  if (outcome === "ok") return { verified: true };
  return { error: outcome === "invalid" ? "invalid" : resetCopy.unreachable };
}

export type NewPasswordState = { error?: "timed_out" | "mismatch" | string } | undefined;

/**
 * Setting the new password, for the session the code opened. No session means the reset timed out or was never started, and the screen says
 * so and starts again. A password Supabase refuses (too weak, the same as the old) leaves the session where it is, so the next try needs no
 * second code. Once the password is set every OTHER session is ended: whoever had the old password somewhere else loses it. The person
 * lands signed in on Home (no frame draws a success screen).
 */
export async function setNewPassword(
  _prev: NewPasswordState,
  formData: FormData,
): Promise<NewPasswordState> {
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirmPassword") ?? "");

  if (password !== confirm) return { error: "mismatch" };
  if (!passwordOk(password)) return { error: PASSWORD_SENTENCE };

  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return { error: "timed_out" };

  const { error } = await supabase.auth.updateUser({ password });
  if (error) return { error: failure("newPassword", error) };

  await supabase.auth.signOut({ scope: "others" });
  revalidatePath("/", "layout");
  redirect("/home");
}

/**
 * The Google button. Starts the OAuth round trip: Supabase returns Google's address (and sets the PKCE verifier cookie through the
 * server client), and the browser is sent there. It comes back to `/auth/callback` (`lib/auth/oauth.ts`). A start that cannot even
 * begin (the provider is switched off, Supabase is unreachable) returns to the screen the person was on with the one failure line.
 */
export async function signInWithGoogle(formData: FormData): Promise<void> {
  const from = cleanFrom(formData.get("from"));
  const next = String(formData.get("next") ?? "") || undefined;

  const h = await headers();
  const redirectTo = callbackUrl(originFromHeaders((n) => h.get(n)), from, next);

  let url: string | null = null;
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.signInWithOAuth({ provider: "google", options: { redirectTo } });
    if (!error) url = data.url;
    else console.warn(`[oauth] could not start (${error.code ?? error.status ?? "error"})`);
  } catch {
    console.warn("[oauth] could not start (unreachable)");
  }

  if (!url) redirect(`/${from}?${FAILED_PARAM}=${FAILED_VALUE}`);
  redirect(url);
}
