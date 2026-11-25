"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "./Icon";

/**
 * The account menu ("Account menu — open", light `5635:8258`, dark `5644:17393`; the menu itself `5637:7361` / `5644:17787`), opened from the
 * account row at the foot of the sidebar, on a desktop and in the phone's drawer. It is the DOOR into Settings and the ONE place that signs out.
 *
 * **Three things, not the frame's five** (Sam, 25 Nov 2026): who is signed in (name and email, as drawn), Settings (`/settings`), Sign out.
 * Dropped: "Keyboard shortcuts" (every shortcut was removed from the product, so there is nothing to list), "Help and feedback" (there is no
 * help content and no feedback channel: an item that opens nothing is what the product has spent weeks taking out) and "Appearance" (it
 * would be a third place that sets the theme; the sidebar's switch is directly above and Settings owns it). A test fails if any of the three words comes back.
 *
 * **Sign out used to be the account row itself**, one tap, as a stand-in until this menu existed (the row's own comment said so). It is now
 * inside the menu, so there is still exactly ONE way to sign out, one tap further away: the row opens the menu and no longer signs anyone out.
 *
 * **Behaviour.** The row is the trigger (`aria-haspopup="menu"`, `aria-expanded`). The menu opens ABOVE it, as the frame draws, the width of
 * the row, over whatever is there (the theme switch, Recent). It closes on Escape (focus returns to the row), on a press outside it, when a
 * route change happens (choosing Settings navigates, and the phone's drawer closes with it), and on Sign out. Opening puts focus on Settings;
 * the arrow keys, Home and End move between the items. A press outside is read on `pointerdown`, which fires for a finger as it does for a mouse,
 * so it works by touch in the drawer, and a tap on the drawer's scrim (which closes the drawer) closes the menu in the same gesture, so it is
 * never found open on the drawer's next opening.
 *
 * **The open state is the route it was opened on**, not a flag an effect resets: the same shape as the drawer's (`MobileNav`), for the same
 * reason, and it is what closes the menu when Settings is chosen.
 *
 * **On a phone** the frame draws only the desktop case. The same component renders in the drawer, the items are 44px tall below `lg` (a finger),
 * and the menu is still the row's width (272px in the 296px drawer). No other phone behaviour was invented.
 *
 * Where it departs from the frame, each with its reason: the email is `text/sub-600` (the frame's `soft-400` is 2.63:1, the ruling of 14 Nov);
 * "Sign out" is `state/error/text` (the frame's `state/error/base` is 3.35:1 and cannot carry 14px text, and in dark it is a different red
 * that does); the items are 14/20 (`onest-medium-xs`, the frame's 13.5 is not a step) at radius 10 (the frame's 9 is not on the scale) and 37px tall.
 */
export const ACCOUNT_MENU_COPY = {
  settings: "Settings",
  signOut: "Sign out",
  menuName: "Account menu",
} as const;

export function AccountMenu({
  user,
  initials,
  onSignOut,
}: {
  user: { name: string; email: string };
  initials: string;
  onSignOut?: () => void;
}) {
  const pathname = usePathname();
  const [openedAt, setOpenedAt] = useState<string | null>(null);
  const open = openedAt === pathname;
  const root = useRef<HTMLDivElement>(null);

  const close = () => setOpenedAt(null);

  useEffect(() => {
    if (!open) return;
    const items = () => [...(root.current?.querySelectorAll<HTMLElement>("[role=menuitem]") ?? [])];
    items()[0]?.focus();
    const onPointer = (e: PointerEvent) => {
      if (root.current && !root.current.contains(e.target as Node)) setOpenedAt(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        // The phone's drawer listens for Escape too; while the menu is open, Escape closes the menu and only the menu (this listener is
        // registered in the capture phase, so it runs first and the drawer never hears it).
        e.preventDefault();
        e.stopPropagation();
        setOpenedAt(null);
        root.current?.querySelector<HTMLElement>("[data-account-trigger]")?.focus();
        return;
      }
      const list = items();
      if (!list.length || !["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) return;
      e.preventDefault();
      const at = list.indexOf(document.activeElement as HTMLElement);
      const next =
        e.key === "Home" ? 0 : e.key === "End" ? list.length - 1 : e.key === "ArrowDown" ? (at + 1) % list.length : (at - 1 + list.length) % list.length;
      list[next].focus();
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey, true);
    };
  }, [open]);

  return (
    <AccountMenuView
      user={user}
      initials={initials}
      open={open}
      onToggle={() => (open ? close() : setOpenedAt(pathname))}
      onSignOut={onSignOut}
      onChoose={() => close()}
      rootRef={root}
    />
  );
}

/** The markup alone: what the tests render and the style guide shows open. */
export function AccountMenuView({
  user,
  initials,
  open,
  onToggle,
  onSignOut,
  onChoose,
  rootRef,
}: {
  user: { name: string; email: string };
  initials: string;
  open: boolean;
  onToggle?: () => void;
  onSignOut?: () => void;
  onChoose?: () => void;
  rootRef?: RefObject<HTMLDivElement | null>;
}) {
  const item =
    "flex h-11 w-full items-center rounded-10 px-2.5 text-left text-onest-medium-xs lg:h-[37px]";
  return (
    <div ref={rootRef} className="relative" data-account-menu>
      {open ? (
        <div
          role="menu"
          aria-label={ACCOUNT_MENU_COPY.menuName}
          className="absolute inset-x-0 bottom-full z-20 mb-2 flex flex-col gap-0.5 rounded-14 border border-stroke-soft-200 bg-bg-white-0 p-2 shadow-[0_14px_34px_rgba(0,0,0,0.16)]"
        >
          <div role="presentation" className="flex flex-col gap-px px-2.5 pb-2.5 pt-2">
            <span className="truncate text-ui-label font-semibold text-text-strong-950">{user.name}</span>
            <span className="truncate text-caption text-text-sub-600">{user.email}</span>
          </div>
          <hr role="separator" className="border-stroke-soft-200" />
          <Link
            role="menuitem"
            href="/settings"
            onClick={onChoose}
            className={`${item} text-text-strong-950 hover:bg-hover-weak`}
          >
            {ACCOUNT_MENU_COPY.settings}
          </Link>
          <hr role="separator" className="border-stroke-soft-200" />
          <form action={onSignOut} role="none">
            <button type="submit" role="menuitem" className={`${item} text-state-error-text hover:bg-hover-weak`}>
              {ACCOUNT_MENU_COPY.signOut}
            </button>
          </form>
        </div>
      ) : null}

      <button
        type="button"
        data-account-trigger
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={onToggle}
        aria-label={`${user.name} — account menu`}
        className="flex w-full items-center gap-2 rounded-14 border border-stroke-soft-200 bg-bg-soft-200 py-2.5 pl-3 pr-2.5 text-left hover:bg-hover-weak"
      >
        <span
          aria-hidden="true"
          className="flex size-11 shrink-0 items-center justify-center rounded-full bg-purple-200 text-ui-label text-text-strong-950"
        >
          {initials}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-ui-label text-text-strong-950">{user.name}</span>
          <span className="block truncate text-caption text-text-sub-600">{user.email}</span>
        </span>
        <Icon name="arrow-down-double" className="size-5 text-text-sub-600" />
      </button>
    </div>
  );
}
