import { redirect } from "next/navigation";
import { ProfileSettings } from "@/components/ProfileSettings";
import { AVATAR_BUCKET, AVATAR_URL_SECONDS } from "@/lib/profile";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Profile Settings — Grasp" };

/** Profile Settings: the picture, Full Name and Email (read-only). One round trip for the row, one signing call if there is a picture. */
export default async function ProfileSettingsPage() {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const user = claims?.claims;
  if (!user) redirect("/login");

  const { data: profile } = await supabase.from("profiles").select("full_name, avatar_url").eq("id", user.sub).maybeSingle();
  let avatarUrl: string | null = null;
  if (profile?.avatar_url) {
    const { data: signed } = await supabase.storage.from(AVATAR_BUCKET).createSignedUrl(profile.avatar_url, AVATAR_URL_SECONDS);
    avatarUrl = signed?.signedUrl ?? null;
  }
  const email = String(user.email ?? "");
  return <ProfileSettings initial={{ fullName: profile?.full_name ?? "", avatarUrl, email }} />;
}
