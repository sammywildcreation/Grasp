"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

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
    // "expired" is its own screen in the design, with its own copy.
    if (/expired/i.test(error.message)) return { error: "expired" };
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
