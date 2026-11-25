import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { signOut } from "@/app/(auth)/actions";
import { createClient } from "@/lib/supabase/server";
import { AVATAR_BUCKET, AVATAR_URL_SECONDS } from "@/lib/profile";

/** Nothing behind the session is ever prerendered. */
export const dynamic = "force-dynamic";

/**
 * The app's data: the session, the profile and the recent list, handed to the
 * shell (`components/AppShell.tsx`, which holds the markup so it can be rendered
 * without a session). The middleware has already turned away anyone without a
 * session; this reads the user for the account row and fails closed if that
 * ever changes.
 */
export default async function AppLayout({ children }: { children: ReactNode }) {
  const supabase = await createClient();

  // getClaims verifies the JWT locally against the project's asymmetric signing
  // key; getUser would ask the Auth server, which is a second round trip to
  // London on top of the one the proxy already made. See lib/supabase/proxy.ts.
  const { data: claims } = await supabase.auth.getClaims();
  const user = claims?.claims ?? null;

  if (!user) redirect("/login");

  // The name lives in profiles. user_metadata is only the transport that
  // carries it through signUp to the trigger that creates the row.
  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name, avatar_url")
    .eq("id", user.sub)
    .single();

  const fullName = profile?.full_name ?? String(user.email ?? "");

  // The sidebar's Recent list, newest first. RLS scopes this to the caller, so
  // there is no user_id filter here — the policy is the filter. A new account
  // has none, which is why the list is data and not a title from the frame.
  const { data: recent } = await supabase
    .from("sources")
    .select("id, title")
    .order("created_at", { ascending: false })
    .limit(5);

  // The picture is in a private bucket, so it is a signed URL: one in-region call, made only for someone who has uploaded one. A URL that cannot be
  // signed is no picture (the initials disc shows), never a failed page.
  let avatarUrl: string | null = null;
  if (profile?.avatar_url) {
    const { data: signed } = await supabase.storage.from(AVATAR_BUCKET).createSignedUrl(profile.avatar_url, AVATAR_URL_SECONDS);
    avatarUrl = signed?.signedUrl ?? null;
  }

  const account = { name: fullName, email: String(user.email ?? ""), avatarUrl };

  return (
    <AppShell user={account} recent={recent ?? []} onSignOut={signOut}>
      {children}
    </AppShell>
  );
}
