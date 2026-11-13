"use client";

import { Icon } from "./Icon";
import { highlightSourcePart, scrollToSourcePage } from "@/lib/source-view";
import { useIsTextSource } from "./SourceUnit";

/**
 * The citation, from the quiz explanation card (5631:8378).
 *
 * This is the whole argument of the product in one control: every generated
 * claim carries the page it came from, so it can be checked. It is not
 * decoration and it does not get dropped when space is tight.
 *
 * Clicking it takes the reader to that page in whichever view they are in,
 * which is the point — a page number you have to go and find yourself is a
 * weaker claim than one that puts the page in front of you. The accessible
 * name stays "Page 7": the button role already says it can be pressed, and
 * inventing copy for it is not mine to do.
 *
 * The page number never comes from the model. It is resolved in our own code
 * from the chunk id the model returned, and a section whose chunk id we did
 * not recognise never reaches this component — it was rejected before the
 * summary was written.
 *
 * Drawn at radius 8, which is not on the ratified six-value scale. By role it
 * is a chip, so it renders at 6.
 */
export function PageChip({ page }: { page: number }) {
  // A pasted text has PARTS, not pages (12 Nov 2026): the chip reads "Part 3" and, after taking the reader there, marks the passage.
  const parts = useIsTextSource();
  return (
    <button
      type="button"
      onClick={() => {
        scrollToSourcePage(page);
        if (parts) highlightSourcePart(page);
      }}
      className="inline-flex shrink-0 items-center gap-1.5 rounded-6 border border-stroke-soft-200 bg-bg-white-0 px-2 py-px text-caption font-medium text-text-strong-950 transition-colors hover:bg-hover-weak"
    >
      <Icon name="copy-link" className="size-3.5 text-text-sub-600" />
      {parts ? "Part" : "Page"} {page}
    </button>
  );
}
