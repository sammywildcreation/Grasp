import type { ReactNode } from "react";

/**
 * The three-panel layout, measured off "File history — panel": a 264px sidebar,
 * a flexible middle, and a right panel, each an inset card on the bg/soft-200
 * page ground with an 8px gutter and 12px top and bottom.
 *
 * Each pane scrolls on its own and the shell does not scroll at all, so the
 * document can run to forty pages without the sidebar or the summary moving.
 * min-h-0 on the flex children is what makes that work: without it a flex item
 * refuses to shrink below its content and scrolls the page instead.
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
  /** Null when an outer layout already provides one. */
  sidebar: ReactNode;
  main: ReactNode;
  panel?: ReactNode;
}) {
  return (
    <div className="flex h-full min-h-0 flex-1 gap-2">
      {sidebar ? <div className="hidden lg:block">{sidebar}</div> : null}
      <main className="min-h-0 min-w-0 flex-1 overflow-y-auto rounded-18 bg-bg-white-0">
        {main}
      </main>
      {panel ? (
        <aside className="hidden min-h-0 w-110 shrink-0 overflow-y-auto rounded-18 bg-bg-white-0 xl:block">
          {panel}
        </aside>
      ) : null}
    </div>
  );
}
