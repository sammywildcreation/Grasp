"use client";

import type { ReactNode } from "react";
import { Icon } from "./Icon";

/**
 * The two floating pills over the document, from "Document" (380:15215).
 *
 * `Toolbar Container` is 680 x 46, `justify-between` — **not a fixed gap**.
 * The 38px between the pills at that width is what space-between leaves, so
 * they pin to the edges of the reading pane rather than sitting a constant
 * distance apart.
 *
 * This is desktop chrome. The mobile frames (5727:3802) draw their own bar and
 * it stays: Document/Text, Read Aloud with its label, search, and a plain
 * `1 / 192` readout. No index, no zoom, no grid.
 *
 * Every value here is measured off the frame:
 *
 *   left pill   radius 12, padding 8/12, inner gap 14, border stroke/soft-200,
 *               drop shadow 0 0 15 at black 16%
 *   right pill  radius 12, padding 6/12, inner gap 12, same border,
 *               shadow 0 4 20 spread 9 at black 10%
 *   dividers    22px tall
 */

/** A 22px hairline, the frame's `Line 3`. */
export function ToolbarDivider() {
  return <span aria-hidden="true" className="h-[22px] w-px shrink-0 bg-stroke-soft-200" />;
}

export function ReaderToolbar({
  viewToggle,
  index,
  zoom,
  readAloud,
  search,
  pageNav,
  pageSelect,
}: {
  viewToggle: ReactNode;
  index: ReactNode;
  zoom: ReactNode;
  readAloud: ReactNode;
  search: ReactNode;
  pageNav: ReactNode;
  /** Carries its own "of N" — see PageSelect. */
  pageSelect: ReactNode;
}) {
  return (
    <div
      // Floats over the document rather than taking a row from it, which is
      // what "near the bottom of the reading pane" means in the frame.
      className="pointer-events-none absolute inset-x-5 bottom-6 z-20 hidden h-[46px] items-center justify-between lg:flex"
    >
      <div className="pointer-events-auto flex h-[46px] items-center rounded-12 border border-stroke-soft-200 bg-bg-white-0 px-3 py-2 drop-shadow-[0_0_15px_rgba(0,0,0,0.16)]">
        <div className="flex items-center gap-3.5">
          {viewToggle}
          {index}
          {zoom}
          <ToolbarDivider />
          {readAloud}
          <ToolbarDivider />
          {search}
        </div>
      </div>

      <div className="pointer-events-auto flex h-11 items-center rounded-12 border border-stroke-soft-200 bg-bg-white-0 px-3 py-1.5 shadow-[0_4px_20px_9px_rgba(0,0,0,0.1)]">
        <div className="flex h-full items-center gap-3">
          {pageNav}
          <ToolbarDivider />
          {pageSelect}
        </div>
      </div>
    </div>
  );
}

/**
 * The zoom readout. Present and inert: the PDF view fits to width and has no
 * zoom of its own yet, and a control that cannot do anything is better drawn
 * disabled than drawn working.
 */
export function ZoomControl({ percent }: { percent: number }) {
  return (
    <span
      // 60 x 30 in the frame, radius 12 — not the page select's 8.
      className="flex h-[30px] w-[60px] shrink-0 cursor-not-allowed items-center justify-center rounded-12 border border-stroke-soft-200 bg-bg-soft-200 text-ui-label text-text-soft-400"
      title="Zoom is not available yet"
    >
      {percent}%
    </span>
  );
}

/**
 * Grid of pages against one page at a time.
 *
 * Grid is rendered and disabled: it means drawing a thumbnail for every page,
 * which is its own piece of work, and a toggle that silently does nothing is
 * worse than one that says why.
 */
export function PageDensity() {
  return (
    <div role="group" aria-label="Page layout" className="flex shrink-0 items-center gap-3.5">
      <button
        type="button"
        disabled
        aria-label="Grid of pages"
        title="Not available yet"
        className="flex size-6 cursor-not-allowed items-center justify-center text-text-soft-400"
      >
        <Icon name="grid-view" className="size-6" />
      </button>
      <button
        type="button"
        aria-label="One page at a time"
        aria-pressed="true"
        className="flex size-6 items-center justify-center text-text-strong-950"
      >
        <Icon name="file-02" className="size-6" />
      </button>
    </div>
  );
}
