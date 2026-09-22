import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { Sidebar } from "@/components/Sidebar";
import { signOut } from "@/app/(auth)/actions";
import { createClient } from "@/lib/supabase/server";

/** Nothing behind the session is ever prerendered. */
export const dynamic = "force-dynamic";

/**
 * The app shell: sidebar on the left, everything else in a panel beside it.
 * The middleware has already turned away anyone without a session; this reads
 * the user for the account row and fails closed if that ever changes.
 */
export default async function AppLayout({ children }: { children: ReactNode }) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  // The name lives in profiles. user_metadata is only the transport that
  // carries it through signUp to the trigger that creates the row.
  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name")
    .eq("id", user.id)
    .single();

  const fullName = profile?.full_name ?? user.email ?? "";

  return (
    <div className="flex min-h-dvh gap-2 bg-bg-soft-200 p-2 py-3">
      <div className="hidden lg:block">
        <Sidebar
          user={{ name: fullName, email: user.email ?? "" }}
          onSignOut={signOut}
        />
      </div>
      <main className="min-w-0 flex-1 rounded-24 bg-bg-white-0">
        {children}
      </main>
    </div>
  );
}
