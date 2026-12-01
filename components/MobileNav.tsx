"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { Avatar } from "./Avatar";
import { Logo } from "./Logo";
import { Sidebar } from "./Sidebar";
import type { NavItem } from "./SidebarNav";

/**
 * The mobile top bar and the nav drawer behind it, from "Home — Mobile · 1 ·
 * Home" (5718:3731) and "· 2 · Menu open" (5718:12169).
 *
 * Below 1024px the sidebar has nowhere to stand, and until now it simply
 * vanished — which took the only route to Library, Recent and sign-out with
 * it. It becomes a 296px drawer over a scrim, opened from the hamburger.
 * Same sidebar, same items, same order: this renders the real component
 * rather than a second copy of it that could drift.
 *
 * The hamburger is three rounded bars because that is what the frame draws —
 * 20x2, 20x2 and 13x2 on a 7px pitch, measured off 5718:3742. It is not an
 * exported icon, so it is not in public/icons and nothing was traced by hand.
 *
 * The avatar is not a control. The frame puts one top right and the account
 * menu that would sit under it is Phase 4, so it renders as a presence and
 * does nothing rather than being a button that goes nowhere. Sign-out is on
 * the account row inside the drawer, where it already lives.
 *
 * Two top bars are drawn. Home (5718:3732) centres the logo on the page
 * ground. A full-screen destination like New source (5742:3913) puts its name
 * where the logo was, on bg/weak-50 under a hairline. Which one shows is keyed
 * off the route here rather than passed down, because a layout cannot read a
 * prop from the page inside it — a stopgap the source-page pass will likely
 * replace with something that also carries that screen's + and pills.
 */
const TITLES: Record<string, string> = {
  "/upload": "New source",
  "/settings": "Settings",
  "/settings/general": "Settings",
  "/settings/profile": "Settings",
  "/settings/privacy": "Settings",
};

/**
 * Routes whose page draws its own top bar and gets no drawer. A source is
 * somewhere you arrived from somewhere else, so its frame carries a back arrow
 * rather than a hamburger — and MOBILE.md is explicit that the hamburger
 * belongs to full screens you navigate to, never to a sheet.
 */
const OWNS_ITS_CHROME = [/^\/sources\//];
export function MobileNav({
  user,
  recent,
  onSignOut,
  items,
}: {
  user: { name: string; email: string; avatarUrl?: string | null };
  recent: { id: string; title: string }[];
  onSignOut?: () => void;
  items?: NavItem[];
}) {
  const pathname = usePathname();

  // Navigating is the commonest way to leave the drawer, and it happens
  // without the drawer knowing — tapping Home from the drawer has to shut it.
  // So the state is the route the drawer was opened on, and "open" is derived
  // from whether that is still the route. Closing on a pathname effect would
  // work too, and would be a second render plus the set-state-in-effect that
  // the lint rule objects to for good reason.
  const [openedAt, setOpenedAt] = useState<string | null>(null);
  const open = openedAt === pathname;

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpenedAt(null);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  const title = TITLES[pathname];
  if (OWNS_ITS_CHROME.some((r) => r.test(pathname))) return null;

  const initials = user.name
    .split(" ")
    .map((part) => part[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();

  return (
    <>
      <header
        className={`flex h-14 shrink-0 items-center gap-3 lg:hidden ${
          title
            ? "border-b border-stroke-soft-200 bg-bg-weak-50 px-4"
            : "justify-between px-4"
        }`}
      >
        <button
          type="button"
          onClick={() => setOpenedAt(pathname)}
          aria-label="Open navigation"
          aria-expanded={open}
          className="flex size-6 flex-col justify-center gap-[5px] rounded-6"
        >
          <span className="h-0.5 w-5 rounded-full bg-text-strong-950" />
          <span className="h-0.5 w-5 rounded-full bg-text-strong-950" />
          <span className="h-0.5 w-[13px] rounded-full bg-text-strong-950" />
        </button>

        {title ? (
          /* Cal Sans/MD, 18/22, which is what the frame uses. */
          <p className="min-w-0 flex-1 truncate text-cal-md font-display text-text-strong-950">
            {title}
          </p>
        ) : (
          <div className="flex items-center gap-2">
            <Logo className="size-8" />
            <span className="text-body-large font-semibold leading-5 text-text-strong-950">
              Grasp
            </span>
          </div>
        )}

        <Avatar initials={initials} url={user.avatarUrl} className="size-8" textClass="text-caption" />
      </header>

      {/* Kept mounted so it can slide, and inert while closed so it is out of
          the tab order and takes no taps through the scrim. */}
      <div
        className="fixed inset-0 z-50 lg:hidden"
        inert={!open}
        aria-hidden={!open}
      >
        <button
          type="button"
          tabIndex={-1}
          aria-label="Close navigation"
          onClick={() => setOpenedAt(null)}
          className={`absolute inset-0 bg-bg-overlay transition-opacity duration-200 ${
            open ? "opacity-100" : "opacity-0"
          }`}
        />
        <div
          className={`absolute inset-y-0 left-0 transition-transform duration-200 ${
            open ? "translate-x-0" : "-translate-x-full"
          }`}
        >
          <Sidebar
            variant="drawer"
            items={items}
            user={user}
            recent={recent}
            onSignOut={onSignOut}
          />
        </div>
      </div>
    </>
  );
}
