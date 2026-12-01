import { redirect } from "next/navigation";
import { PrivacySettings } from "@/components/PrivacySettings";
import { passwordState } from "@/lib/account-password";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Privacy & Security — Grasp" };

/**
 * Privacy & Security: Change Password. Whether the account HAS a password is asked of the database on every visit (`current_user_has_password()`, one boolean
 * about the caller; see `lib/account-password.ts`), so it is exact and flips the moment a password is set: this page reads cookies, so it is rendered fresh and
 * nothing here is cached. If the question cannot be answered, the page says so rather than guessing.
 */
export default async function PrivacySettingsPage() {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims) redirect("/login");
  const { data, error } = await supabase.rpc("current_user_has_password");
  if (error) console.warn(`[privacy] could not tell whether the account has a password (${error.code ?? "error"})`);
  const state = passwordState(data, error);
  return <PrivacySettings hasPassword={state === "unknown" ? null : state === "yes"} />;
}
