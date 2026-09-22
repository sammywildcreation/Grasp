import { Icon, type IconName } from "./Icon";
import { Logo } from "./Logo";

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
export type SidebarItem = {
  icon: IconName;
  label: string;
  active?: boolean;
};

export const sidebarItems: SidebarItem[] = [
  { icon: "home", label: "Home" },
  { icon: "archive", label: "Library", active: true },
];

export function Sidebar({
  items = sidebarItems,
  recent = ["Measuring Social Impact: A Practical Guide"],
  user = { name: "Samuel Balogun", email: "Sam@gmail.com" },
  onSignOut,
}: {
  items?: SidebarItem[];
  recent?: string[];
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
    <nav className="flex h-full w-66 shrink-0 flex-col justify-between rounded-18 bg-bg-white-0">
      <div>
        <div className="flex items-center gap-2.5 border-b border-stroke-soft-200 px-3.5 py-5">
          <Logo />
          <span className="text-body-large font-semibold leading-5 text-text-strong-950">
            Grasp
          </span>
        </div>

        <div className="flex flex-col gap-1.5 px-3.5 pt-3.5">
          {items.map((item) => (
            <a
              key={item.label}
              href="#"
              className={`flex h-10.5 items-center gap-2 rounded-10 px-3 py-2 text-ui-label font-light ${
                item.active
                  ? "bg-bg-active-50 text-text-strong-950"
                  : "text-text-soft-400 hover:bg-hover-weak"
              }`}
            >
              <Icon
                name={item.icon}
                className={item.active ? "size-5 text-orange-500" : "size-5"}
              />
              {item.label}
            </a>
          ))}
        </div>

        <hr className="my-3.5 border-stroke-soft-200" />

        <div className="flex flex-col gap-1 px-3.5">
          <p className="px-3 py-2 text-caption font-light text-text-soft-400">
            Recent
          </p>
          {recent.map((title) => (
            <a
              key={title}
              href="#"
              className="truncate rounded-10 px-3 py-2 text-ui-label font-light text-text-sub-600 hover:bg-hover-weak"
            >
              {title}
            </a>
          ))}
        </div>
      </div>

      <form action={onSignOut} className="p-3">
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
    </nav>
  );
}
