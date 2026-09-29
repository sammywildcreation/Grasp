"use client";

import type { ReactNode } from "react";
import { Icon } from "./Icon";
import type { SourceView } from "@/lib/source-view";

/**
 * The two floating pills over the document, from "Document" (380:15215).
 *
 * `Toolbar Container` is 680 x 46, `justify-between` — **not a fixed gap**.
 * The 38px between the pills at that width is what space-between leaves, so
 * they pin to the edges of the reading pane rather than sitting a constant
 * distance apart.
 *
 * This is desktop chrome. The mobile bar (5727:3891) draws its own: the view
 * pair, Read Aloud with its label, search, and a page indicator. No index, no
 * zoom.
 *
 * **The right pill is absent entirely for a source with no document** — audio,
 * video and links. A transcript is not paginated, so a page indicator there
 * would be a number with nothing behind it. The left pill stays: read aloud
 * and search both work on a transcript.
 *
 * Every value here is measured off the frame:
 *
 *   container   680 x 44, justify-between — the 94px between the pills is
 *               what space-between leaves, not a gap
 *   left pill   373 x 44, radius 12, padding 8/12, inner gap 14,
 *               border stroke/soft-200, drop shadow 0 0 15 at black 16%
 *   right pill  213 x 44, radius 12, padding 6/12, inner gap 12, same border,
 *               shadow 0 4 20 spread 9 at black 10%
 *   dividers    22px tall
 */

/** A 22px hairline, the frame's `Line 3`. */
export function ToolbarDivider() {
  return <span aria-hidden="true" className="h-[22px] w-px shrink-0 bg-stroke-soft-200" />;
}

export function ReaderToolbar({
  index,
  zoom,
  readAloud,
  search,
  pageNav,
  pageSelect,
  showPages = true,
  replaceLeft,
}: {
  index: ReactNode;
  zoom: ReactNode;
  readAloud: ReactNode;
  search: ReactNode;
  pageNav: ReactNode;
  /** Carries its own "of N" — see PageSelect. */
  pageSelect: ReactNode;
  /** False for a source with no document: the whole right pill goes. */
  showPages?: boolean;
  /**
   * Takes the left pill's place entirely — the read-aloud bar, while it is
   * reading. Reading is a mode, and the frame swaps the pill for it rather
   * than squeezing a seventh control in.
   */
  replaceLeft?: ReactNode;
}) {
  return (
    <div
      // Floats over the document rather than taking a row from it, which is
      // what "near the bottom of the reading pane" means in the frame.
      className="pointer-events-none absolute inset-x-5 bottom-6 z-20 hidden h-11 items-center justify-between lg:flex"
    >
      {replaceLeft ?? (
        <div className="pointer-events-auto flex h-11 items-center rounded-12 border border-stroke-soft-200 bg-bg-white-0 px-3 py-2 drop-shadow-[0_0_15px_rgba(0,0,0,0.16)]">
          <div className="flex items-center gap-3.5">
            {index}
            {zoom}
            <ToolbarDivider />
            {readAloud}
            <ToolbarDivider />
            {search}
          </div>
        </div>
      )}

      {showPages ? (
        <div className="pointer-events-auto flex h-11 items-center rounded-12 border border-stroke-soft-200 bg-bg-white-0 px-3 py-1.5 shadow-[0_4px_20px_9px_rgba(0,0,0,0.1)]">
          <div className="flex h-full items-center gap-3">
            {pageNav}
            <ToolbarDivider />
            {pageSelect}
          </div>
        </div>
      ) : null}
    </div>
  );
}

/**
 * Zoom, meaning "make this bigger" — text size in the Text view, page zoom in
 * the Document view, one control and one range.
 *
 * It was a page-zoom leftover from a design where text was not the default.
 * A control that means the same thing and does the sensible thing in each view
 * is less surprising than one that greys out in half of them, and the bar keeps
 * a fixed shape either way.
 *
 * Click to step. The frame draws the value alone in a pill with no chevron, so
 * it is a button rather than a select — and 100 is the floor, because zooming
 * *out* of a document that already fits its column is not something anyone
 * asked for.
 */
export const ZOOM_STEPS = [100, 125, 150, 175, 200] as const;

export function ZoomControl({
  percent,
  onChange,
}: {
  percent: number;
  onChange: (percent: number) => void;
}) {
  const next = ZOOM_STEPS[(ZOOM_STEPS.indexOf(percent as 100) + 1) % ZOOM_STEPS.length];
  return (
    <button
      type="button"
      onClick={() => onChange(next)}
      aria-label={`Zoom, currently ${percent} per cent. Next is ${next} per cent.`}
      // 60 x 28 in the frame, radius 12 — not the page select's 8.
      className="flex h-[28px] w-[60px] shrink-0 items-center justify-center rounded-12 border border-stroke-soft-200 bg-bg-soft-200 text-ui-label tabular-nums text-text-strong-950 transition-colors hover:bg-hover-weak"
    >
      {percent}%
    </button>
  );
}

/**
 * The view pair: extracted text, or the document it came from.
 *
 * This replaced a `Document | Text` segmented toggle. The pair carries the
 * same state in the space of two icons, which is what let Read Aloud have its
 * label back.
 *
 * **Absent entirely when there is no document** rather than present and
 * disabled — an audio source has no second view to offer, and a dead half of a
 * pair invites the question of what it would have done.
 */
export function ViewPair({
  value,
  onChange,
}: {
  value: SourceView;
  onChange: (view: SourceView) => void;
}) {
  const style = (active: boolean) =>
    `flex size-6 shrink-0 items-center justify-center transition-colors ${
      active ? "text-orange-500" : "text-text-sub-600 hover:text-text-strong-950"
    }`;

  return (
    <div role="group" aria-label="View" className="flex shrink-0 items-center gap-3.5">
      <button
        type="button"
        aria-label="Extracted text"
        aria-pressed={value === "text"}
        onClick={() => onChange("text")}
        className={style(value === "text")}
      >
        <Icon name="text-lines" className="size-6" />
      </button>
      <button
        type="button"
        aria-label="Document"
        aria-pressed={value === "document"}
        onClick={() => onChange("document")}
        className={style(value === "document")}
      >
        <Icon name="file-02" className="size-6" />
      </button>
    </div>
  );
}
