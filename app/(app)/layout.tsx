import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { MobileNav } from "@/components/MobileNav";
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
    .select("full_name")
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

  const account = { name: fullName, email: String(user.email ?? "") };

  return (
    // The shell is exactly one viewport tall and never scrolls, so the sidebar
    // cannot be carried off the top by a long document. Each pane inside owns
    // its own scrolling.
    //
    // The children slot deliberately carries no panel chrome: a page with two
    // panes needs to draw both itself, and wrapping it in one here produced a
    // panel inside a panel.
    //
    // Below 1024px it stacks instead: the top bar on top, the content card
    // under it in an 8px gutter, and the sidebar moved into the drawer the top
    // bar opens. Before this the sidebar simply disappeared below lg, which
    // took Library, Recent and the only way to sign out with it.
    <div className="flex h-dvh flex-col overflow-hidden bg-bg-soft-200 lg:flex-row lg:gap-2 lg:p-2 lg:py-3">
      <MobileNav
        user={account}
        recent={recent ?? []}
        onSignOut={signOut}
      />

      <div className="hidden lg:block">
        <Sidebar
          user={account}
          recent={recent ?? []}
          onSignOut={signOut}
        />
      </div>

      <div className="flex min-h-0 min-w-0 flex-1 gap-2 px-2 pb-2 lg:p-0">
        {children}
      </div>
    </div>
  );
}
