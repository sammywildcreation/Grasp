"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon, type IconName } from "./Icon";

/**
 * The nav rows. Client-only, and deliberately nothing else is — active state
 * is the one thing on the sidebar that depends on the current route, and
 * usePathname is the only way a layout can know it. Everything above and below
 * this stays a Server Component.
 *
 * An item without an href is rendered but does not navigate, and can never be
 * active. Library is in that state until Phase 4 builds the page: a nav item
 * that 404s is worse than one that waits.
 */
export type NavItem = {
  icon: IconName;
  label: string;
  href?: string;
};

export function SidebarNav({
  items,
  activeHref,
}: {
  items: NavItem[];
  /**
   * Overrides the real route. Only the style guide passes this — a gallery has
   * no route of its own, and the active row is a designed state that has to be
   * demonstrable somewhere.
   */
  activeHref?: string;
}) {
  const realPath = usePathname();
  const pathname = activeHref ?? realPath;

  return (
    <div className="flex flex-col gap-1.5 px-3.5 pt-3.5">
      {items.map((item) => {
        const active = Boolean(
          item.href &&
            (pathname === item.href || pathname.startsWith(`${item.href}/`)),
        );

        const className = `flex h-10.5 items-center gap-2 rounded-10 px-3 py-2 text-ui-label font-light ${
          active
            ? "bg-bg-active-50 text-text-strong-950"
            : "text-text-soft-400 hover:bg-hover-weak"
        }`;

        const inner = (
          <>
            <Icon
              name={item.icon}
              className={active ? "size-5 text-orange-500" : "size-5"}
            />
            {item.label}
          </>
        );

        return item.href ? (
          <Link
            key={item.label}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={className}
          >
            {inner}
          </Link>
        ) : (
          <span key={item.label} className={className}>
            {inner}
          </span>
        );
      })}
    </div>
  );
}
