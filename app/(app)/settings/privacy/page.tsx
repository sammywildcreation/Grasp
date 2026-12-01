import { redirect } from "next/navigation";
import { PrivacySettings } from "@/components/PrivacySettings";
import { hasPasswordLogin } from "@/lib/account-login";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Privacy & Security — Grasp" };

/**
 * Privacy & Security: Change Password. Whether the account HAS a password comes from the verified token (`getClaims`, which verifies locally and
 * costs no round trip): its `app_metadata.providers` names how the account signs in. An account that only ever signed in with Google has no password
 * to change, and the page says how to set one (`PrivacySettings`).
 */
export default async function PrivacySettingsPage() {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const user = claims?.claims;
  if (!user) redirect("/login");
  return <PrivacySettings hasPassword={hasPasswordLogin(user.app_metadata)} />;
}
