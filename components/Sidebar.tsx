import Link from "next/link";
import { Icon } from "./Icon";
import { Logo } from "./Logo";
import { SidebarNav, type NavItem } from "./SidebarNav";
import { ThemeSwitch } from "./ThemeSwitch";

/**
 * Sidebar, measured off "Dashboard — library reworked" and
 * "Library — history list".
 *
 * Home with a home icon and Library, and nothing else. The frames also draw a
 * Search item — it read "Search Chats" until the copy pass of 22 Sep 2026 and
 * is now just "Search". It is still not built here: CLAUDE.md locks the
 * sidebar to Home and Library, and dropping the word "Chats" resolves the
 * vocabulary clash but not that lock. Whether Search now belongs is Sam's
 * call, not something to add quietly.
 * There is no plus icon and no keyboard-shortcut badge.
 *
 * Measured: panel 264px on radius 24, nav items 42px tall on radius 8 with a
 * 6px gap, 14px side inset, labels at Onest Light 14/20.
 */
export const sidebarItems: NavItem[] = [
  { icon: "home", label: "Home", href: "/home" },
  // No href until Phase 4 builds the page.
  { icon: "archive", label: "Library" },
];

export function Sidebar({
  items = sidebarItems,
  recent = [],
  user = { name: "Samuel Balogun", email: "Sam@gmail.com" },
  onSignOut,
  activeHref,
  variant = "panel",
}: {
  items?: NavItem[];
  /**
   * "panel" is the desktop column: 264px, inset, rounded. "drawer" is the same
   * sidebar as the mobile slide-in — 296px, full height, square against the
   * screen edge. Same items in the same order either way; only the box differs,
   * which is why this is a variant rather than a second component.
   */
  variant?: "panel" | "drawer";
  /** Style-guide only; see SidebarNav. */
  activeHref?: string;
  /**
   * The user's most recent sources. Empty is the normal state for a new
   * account, so it defaults to empty rather than to a title from the frame —
   * that placeholder shipped once and showed a stranger's document to someone
   * with no sources at all.
   */
  recent?: { id: string; title: string }[];
  user?: { name: string; email: string };
  /**
   * The design has a proper account menu (5635:8258) that Phase 1 does not
   * build. Until it exists this is the only way out of the app, so the row
   * signs out and says so rather than being a dead control.
   */
  onSignOut?: () => void;
}) {
  const initials = user.name
    .split(" ")
    .map((part) => part[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();

  return (
    <nav
      className={`flex h-full shrink-0 flex-col justify-between overflow-hidden bg-bg-white-0 ${
        variant === "drawer" ? "w-[296px]" : "w-66 rounded-18"
      }`}
    >
      {/* Scrolls internally if Recent grows, so the account row below stays
          pinned to the bottom rather than being pushed out of view. */}
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="flex items-center gap-2.5 border-b border-stroke-soft-200 px-3.5 py-5">
          <Logo />
          <span className="text-body-large font-semibold leading-5 text-text-strong-950">
            Grasp
          </span>
        </div>

        <SidebarNav items={items} activeHref={activeHref} />

        {recent.length > 0 ? (
          <>
            <hr className="my-3.5 border-stroke-soft-200" />

            <div className="flex flex-col gap-1 px-3.5">
              <p className="px-3 py-2 text-caption font-light text-text-soft-400">
                Recent
              </p>
              {/* These are the only route to a source in the app. Library is
                  Phase 4 and the dashboard has no card list, so until one
                  exists the only other way to a source page is being
                  redirected to it straight after an upload — which is how the
                  desktop source page went unreachable without anyone noticing
                  it had. */}
              {recent.map((source) => (
                <Link
                  key={source.id}
                  href={`/sources/${source.id}`}
                  title={source.title}
                  className="truncate rounded-10 px-3 py-2 text-ui-label font-light text-text-sub-600 hover:bg-hover-weak"
                >
                  {source.title}
                </Link>
              ))}
            </div>
          </>
        ) : null}
      </div>

      <div className="flex flex-col gap-2 p-3">
        <ThemeSwitch />

        <form action={onSignOut}>
          <button
            type="submit"
            title="Sign out"
            aria-label={`${user.name} — sign out`}
            className="flex w-full items-center gap-2 rounded-14 border border-stroke-soft-200 bg-bg-soft-200 py-2.5 pl-3 pr-2.5 text-left hover:bg-hover-weak"
          >
            <span
              aria-hidden="true"
              className="flex size-11 shrink-0 items-center justify-center rounded-full bg-purple-200 text-ui-label text-text-strong-950"
            >
              {initials}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-ui-label text-text-strong-950">
                {user.name}
              </span>
              <span className="block truncate text-caption text-text-soft-400">
                {user.email}
              </span>
            </span>
            <Icon name="arrow-down-double" className="size-5 text-text-soft-400" />
          </button>
        </form>
      </div>
    </nav>
  );
}
