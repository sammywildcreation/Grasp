import type { ReactNode } from "react";
import { ConnectionBanner } from "./ConnectionBanner";
import { MobileNav } from "./MobileNav";
import { Sidebar } from "./Sidebar";

/**
 * The app shell: the sidebar on the left, everything else in a panel beside it. It was the JSX of `app/(app)/layout.tsx`; it is
 * its own component (21 Nov 2026) so that it can be rendered without a session, which is the only way to prove by pixels that
 * adding the offline banner moved nothing. The layout still does the data (the session, the profile, the recent list) and hands
 * it here.
 *
 * The shell is exactly one viewport tall and never scrolls, so the sidebar cannot be carried off the top by a long document. Each
 * pane inside owns its own scrolling.
 *
 * The children slot deliberately carries no panel chrome: a page with two panes needs to draw both itself, and wrapping it in one
 * here produced a panel inside a panel.
 *
 * Below 1024px it stacks instead: the top bar on top, the content card under it in an 8px gutter, and the sidebar moved into the
 * drawer the top bar opens. Before this the sidebar simply disappeared below lg, which took Library, Recent and the only way to
 * sign out with it.
 *
 * **The one change in this move: the content slot is now a column holding the page AND the offline banner.** The page's own box is
 * the old slot's classes, unchanged, so with the banner absent (the normal case: it renders nothing) the page sits exactly where it
 * did. The banner is a ROW, not an overlay, so it can never cover the reader's toolbar, the minimised sheet's bar or the top bar
 * (see `ConnectionBanner`).
 */
export function AppShell({
  user,
  recent,
  onSignOut,
  children,
}: {
  user: { name: string; email: string; avatarUrl?: string | null };
  recent: { id: string; title: string }[];
  onSignOut: () => void;
  children: ReactNode;
}) {
  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-bg-soft-200 lg:flex-row lg:gap-2 lg:p-2 lg:py-3">
      <MobileNav user={user} recent={recent} onSignOut={onSignOut} />

      <div className="hidden lg:block">
        <Sidebar user={user} recent={recent} onSignOut={onSignOut} />
      </div>

      <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-2">
        <div className="flex min-h-0 min-w-0 flex-1 gap-2 px-2 pb-2 lg:p-0">{children}</div>
        <ConnectionBanner />
      </div>
    </div>
  );
}
