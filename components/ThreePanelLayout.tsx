import type { ReactNode } from "react";

/**
 * The three-panel layout, measured off "File history — panel": a 264px sidebar,
 * a flexible middle, and a right panel, each an inset card on the bg/soft-200
 * page ground with an 8px gutter and 12px top and bottom.
 *
 * Responsive behaviour below desktop is deliberately not designed yet, so this
 * holds the desktop layout from 1024px up and stacks below it — the right panel
 * drops away first, then the sidebar. That is a build-time decision, made here
 * out loud rather than in the frames.
 */
export function ThreePanelLayout({
  sidebar,
  main,
  panel,
}: {
  sidebar: ReactNode;
  main: ReactNode;
  panel?: ReactNode;
}) {
  return (
    <div className="flex min-h-full gap-2 bg-bg-soft-200 p-2 py-3">
      <div className="hidden lg:block">{sidebar}</div>
      <main className="min-w-0 flex-1 rounded-24 bg-bg-white-0">{main}</main>
      {panel ? (
        <aside className="hidden w-110 shrink-0 rounded-24 bg-bg-white-0 xl:block">
          {panel}
        </aside>
      ) : null}
    </div>
  );
}
