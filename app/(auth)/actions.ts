"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requestPasswordReset } from "@/lib/auth/reset";

export type AuthState = { error?: string } | undefined;

/**
 * Supabase's error strings are not design copy, and the frames only supply
 * copy for the two OTP failures. Anything else is surfaced as Supabase wrote
 * it rather than paraphrased into microcopy nobody approved.
 */
function message(error: { message: string }) {
  return error.message;
}

export async function signIn(
  _prev: AuthState,
  formData: FormData,
): Promise<AuthState> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const next = String(formData.get("next") ?? "/home");

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });

  if (error) {
    // An unconfirmed account is not a failure, it is an unfinished signup.
    if (error.code === "email_not_confirmed") {
      redirect(`/verify?email=${encodeURIComponent(email)}`);
    }
    return { error: message(error) };
  }

  revalidatePath("/", "layout");
  redirect(next.startsWith("/") ? next : "/home");
}

export async function signUp(
  _prev: AuthState,
  formData: FormData,
): Promise<AuthState> {
  const fullName = String(formData.get("fullName") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirmPassword") ?? "");

  if (password !== confirm) {
    return { error: "Passwords do not match." };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signUp({
    email,
    password,
    // Metadata is the transport, not the store: a trigger on auth.users reads
    // full_name out of it and writes the profiles row, which is what the app
    // reads back. signUp has no other way to pass a value through.
    options: { data: { full_name: fullName } },
  });

  if (error) return { error: message(error) };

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

  if (error) return { error: message(error) };
  return { error: undefined };
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  revalidatePath("/", "layout");
  redirect("/login");
}

export type ResetRequestState = { sent?: true; error?: "unreachable" } | undefined;

/**
 * Asking for a reset link. The answer is the same for an address with an account and one without (`lib/auth/reset.ts`). The mail goes out
 * through Supabase Auth, the same path the signup code uses; the link itself is the recovery template in the dashboard.
 */
export async function requestReset(
  _prev: ResetRequestState,
  formData: FormData,
): Promise<ResetRequestState> {
  const email = String(formData.get("email") ?? "");
  const supabase = await createClient();
  const outcome = await requestPasswordReset(supabase, email, (line) => console.warn(`[reset] ${line}`));
  return outcome === "sent" ? { sent: true } : { error: "unreachable" };
}

export type NewPasswordState = { error?: "expired" | "mismatch" | string; recovered?: true } | undefined;

/**
 * Setting the new password. The emailed link carries a token the server turns into a session (`verifyOtp`, type recovery) when this is
 * submitted, NOT when the page loads: an email scanner that opens the link would otherwise spend it before the person does.
 *
 * If the token verifies and the password is then refused (too weak, the same as the old one), the person already holds a recovery
 * session and the token is spent, so the answer carries `recovered` and the next try goes without the token.
 * Once the password is set every OTHER session is ended: whoever had the old password in another place loses it.
 * The person lands signed in, on Home (no frame draws a success screen).
 */
export async function setNewPassword(
  _prev: NewPasswordState,
  formData: FormData,
): Promise<NewPasswordState> {
  const tokenHash = String(formData.get("token_hash") ?? "");
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirmPassword") ?? "");

  if (password !== confirm) return { error: "mismatch", recovered: tokenHash ? undefined : true };

  const supabase = await createClient();
  let recovered = !tokenHash;
  if (tokenHash) {
    const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: "recovery" });
    // GoTrue cannot tell an expired link from one already used; both are "expired" here, and neither is the reader's doing.
    if (error) return { error: "expired" };
    recovered = true;
  } else {
    const { data } = await supabase.auth.getUser();
    if (!data.user) return { error: "expired" };
  }

  const { error } = await supabase.auth.updateUser({ password });
  if (error) return { error: message(error), recovered: recovered ? true : undefined };

  await supabase.auth.signOut({ scope: "others" });
  revalidatePath("/", "layout");
  redirect("/home");
}
