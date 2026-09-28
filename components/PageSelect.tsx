"use client";

import { Icon } from "./Icon";
import { scrollToSourcePage } from "@/lib/source-view";

/**
 * `1 ▾ of 192` — the right pill's page control, from 380:15215.
 *
 * **A select, not a text field.** The frame draws `chevron-down-small` beside
 * the number, and the word "Page" that used to precede it is gone — the pill
 * reads `1 ▾ of 192` and nothing else. The free-text jump that preceded this
 * is replaced rather than moved.
 *
 * It is a real `<select>`. A listbox built by hand would have to re-implement
 * type-ahead, keyboard paging and the mobile wheel, all of which a reader
 * jumping through 192 pages actually uses, and all of which the platform
 * already has.
 *
 * **Width hugs rather than sitting at the frame's 52px.** 52 is what one digit
 * needs; a 192-page document needs three, and a control that clips its own
 * value is worse than one a few pixels wider than drawn.
 */
export function PageSelect({
  currentPage,
  pageCount,
}: {
  currentPage: number | null;
  pageCount: number | null;
}) {
  const total = pageCount && pageCount > 0 ? pageCount : 1;
  const value = currentPage && currentPage >= 1 ? Math.min(currentPage, total) : 1;

  return (
    <div className="flex h-full shrink-0 items-center gap-3">
      <div className="relative flex h-8 min-w-[52px] shrink-0 items-center rounded-8 border border-stroke-soft-200 bg-bg-soft-200">
        <select
          aria-label="Go to page"
          value={value}
          onChange={(e) => scrollToSourcePage(Number(e.target.value))}
          // appearance-none so the chevron is ours; the native one differs on
          // every platform and would sit where the frame puts nothing.
          className="h-full w-full appearance-none bg-transparent py-1 ps-3 pe-6 text-ui-label text-text-strong-950 outline-none"
        >
          {Array.from({ length: total }, (_, i) => i + 1).map((page) => (
            <option key={page} value={page}>
              {page}
            </option>
          ))}
        </select>
        <Icon
          name="chevron-down-small"
          className="pointer-events-none absolute end-1.5 size-4 text-text-sub-600"
        />
      </div>

      {pageCount ? (
        <span className="shrink-0 whitespace-nowrap text-onest-regular-xs tabular-nums text-text-sub-600">
          of {pageCount}
        </span>
      ) : null}
    </div>
  );
}

/**
 * The mobile bar's readout: `1 / 192`, per 5727:3802.
 *
 * Not a select. The mobile frame draws a readout, and the ruling was explicit
 * that mobile keeps its own bar rather than taking the desktop chrome.
 */
export function PageReadout({
  currentPage,
  pageCount,
}: {
  currentPage: number | null;
  pageCount: number | null;
}) {
  if (!pageCount) return null;
  return (
    <span className="shrink-0 whitespace-nowrap text-onest-regular-xs tabular-nums text-text-sub-600">
      <span className="text-text-strong-950">{currentPage ?? 1}</span> / {pageCount}
    </span>
  );
}
