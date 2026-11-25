"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "./Icon";
import {
  SETTINGS_COPY,
  SETTINGS_ROOT,
  SETTINGS_SECTIONS,
  activeSectionId,
  isSettingsIndex,
} from "@/lib/settings";

/**
 * The Settings page's frame (frame `Desktop - 149`, light `393:26389`, dark `426:36234`): the header (a gear in a circle, "Settings Page",
 * its line), the section nav, and the body under them.
 *
 * **The nav is a row of tabs under the header, as the frame draws it, not a left-hand column** (the brief for this slice said left-hand; the
 * frame, which this takes layout from, has it across the top: Sam to say if he wants a column). Tabs are the three sections only: the
 * frame's Notifications and Subscription are ruled out of v1 (`lib/settings.ts`).
 *
 * **On a phone there is no tab row.** The sections are a list (`SettingsList`) and tapping one opens it with a back control (no frame
 * exists: plain existing patterns, the sources page's back arrow). Which of the two a phone shows is decided by the route: `/settings` is
 * the list, `/settings/general` is the section. On a desktop `/settings` shows General itself, so the tabs have somewhere to be.
 *
 * Client only for `usePathname`: which tab is active, and whether the phone header and back control show, depend on the route, and a
 * layout cannot read it (the same reason `SidebarNav` is a client component).
 */
export function SettingsChrome({ children }: { children: ReactNode }) {
  return <SettingsChromeView pathname={usePathname()}>{children}</SettingsChromeView>;
}

/** The markup alone, given the route: what the tests render and what the style guide shows at each path (a gallery has no `/settings` route). */
export function SettingsChromeView({ pathname, children }: { pathname: string; children: ReactNode }) {
  const active = activeSectionId(pathname);
  const index = isSettingsIndex(pathname);

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-18 bg-bg-white-0">
      {/* The page's own name. On a phone it heads the list only: inside a section the back control and the section's title do that job. */}
      <header
        className={`shrink-0 items-center gap-3.5 border-b border-stroke-soft-200 px-4 py-4 lg:px-6 ${
          index ? "flex" : "hidden lg:flex"
        }`}
      >
        <span className="flex size-9.5 shrink-0 items-center justify-center rounded-full border border-stroke-soft-200 bg-bg-white-0 text-text-sub-600">
          <Icon name="settings" className="size-5" />
        </span>
        <div className="min-w-0">
          <h1 className="truncate text-onest-semibold-md text-text-strong-950">{SETTINGS_COPY.title}</h1>
          <p className="text-ui-label text-text-sub-600 max-sm:line-clamp-2">{SETTINGS_COPY.subtitle}</p>
        </div>
      </header>

      <nav aria-label="Settings sections" className="hidden shrink-0 border-b border-stroke-soft-200 px-4 lg:flex">
        {SETTINGS_SECTIONS.map((s) => {
          const current = s.id === active;
          const cls = `relative flex h-12 flex-1 items-center justify-center px-4 text-onest-medium-xs ${
            current ? "text-text-strong-950" : "text-text-sub-600"
          }`;
          const underline = current ? (
            <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-0.5 bg-orange-500" />
          ) : null;
          return s.built ? (
            <Link
              key={s.id}
              href={s.href}
              aria-current={current ? "page" : undefined}
              className={`${cls} ${current ? "" : "hover:text-text-strong-950"}`}
            >
              {s.label}
              {underline}
            </Link>
          ) : (
            <span
              key={s.id}
              aria-disabled="true"
              title={SETTINGS_COPY.unbuilt}
              className={`${cls} cursor-not-allowed text-text-soft-400`}
            >
              {s.label}
            </span>
          );
        })}
      </nav>

      <div className="min-h-0 flex-1 overflow-y-auto bg-bg-soft-200 p-3">
        {index ? null : (
          <Link
            href={SETTINGS_ROOT}
            className="mb-3 inline-flex h-10.5 items-center gap-2 rounded-10 px-2 text-ui-label text-text-strong-950 hover:bg-hover-weak lg:hidden"
          >
            <Icon name="arrow-left" className="size-5" />
            {SETTINGS_COPY.back}
          </Link>
        )}
        {children}
      </div>
    </div>
  );
}
