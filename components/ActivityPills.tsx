"use client";

import { FeatureIcon, type Feature } from "./FeatureIcon";

/**
 * The activity row: Quiz, Flashcards, Summary. One row of three, no overflow
 * chevron (Sam, 6 Oct 2026). It is the mobile top bar's row, from "Source — Mobile
 * · 1" (5727:3802), and the desktop source panel's, from the Flash Card frames
 * (380:17388 and the rest) — one component, so a change reaches both.
 *
 * **None is selected on arrival** and nothing is generated until one is
 * tapped — that is the locked behaviour, not a loading state.
 *
 * **A selected chip is a grey ground plus the stroke; an unselected one carries the
 * stroke only** (Sam, 6 Oct 2026: the design decides every colour, and the frames
 * draw it so). The earlier orange outline and the orange fill were both builds that
 * differed from the design for a reason agreed in chat, which is now banned: where
 * build and design disagree, one side moves, and nothing differs on purpose.
 *
 * **A chip for something already made carries a dot.** Three identical chips
 * cannot tell a reader whether a summary is waiting or whether tapping would start
 * one — which is the question the Library row's chips answer everywhere else. A
 * dot rather than a fill, because a fill means *selected*.
 */
export type Activity = Feature;

const LABEL: Record<Activity, string> = {
  quiz: "Quiz",
  flashcards: "Flashcards",
  summary: "Summary",
};

const ORDER: Activity[] = ["quiz", "flashcards", "summary"];

export function ActivityPills({
  selected,
  made = [],
  onSelect,
  className = "px-4 py-2",
  disabled = false,
}: {
  selected: Activity | null;
  /** Activities that already exist for this source. */
  made?: Activity[];
  /** Optional so the style guide can render the row: it is a Server Component. */
  onSelect?: (activity: Activity) => void;
  /** The row's own padding: the mobile bar insets it, the desktop panel does not. */
  className?: string;
  /**
   * NOT YET: there is no source to generate from (the New source screen, 14 Nov 2026; the 6 Oct ruling is that the chips are present and disabled until a source
   * exists). Drawn as the inactive state it is: a weak ground and `text/soft-400`, where low contrast is doing its job, with the panel's own line saying why. It reads
   * as "not yet", not broken, because the line beside it tells the reader what comes first.
   */
  disabled?: boolean;
}) {
  const base =
    "flex shrink-0 items-center gap-2 rounded-full border px-3.5 py-2 text-ui-label transition-colors";

  return (
    <div
      className={`flex gap-2 ${className.includes("flex-wrap") ? "" : "overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"} ${className}`}
    >
      {ORDER.map((activity) => {
        const on = selected === activity;
        return (
          <button
            key={activity}
            type="button"
            aria-pressed={on}
            disabled={disabled}
            onClick={() => onSelect?.(activity)}
            className={`${base} ${
              disabled
                ? "cursor-not-allowed border-stroke-soft-200 bg-bg-weak-50 text-text-soft-400"
                : on
                ? "border-stroke-soft-200 bg-bg-weak-50 text-text-strong-950"
                : "border-stroke-soft-200 bg-bg-white-0 text-text-strong-950"
            }`}
          >
            <FeatureIcon feature={activity} className="size-4" />
            {LABEL[activity]}
            {made.includes(activity) ? <Dot /> : null}
          </button>
        );
      })}
    </div>
  );
}

/**
 * "There is one of these already."
 *
 * Two parts, because a dot on its own is only visible. `aria-label` on a bare
 * span does nothing — a generic role cannot take a name — so the fact is said
 * in text that joins the button's own accessible name, and the dot itself is
 * hidden from the a11y tree so it is not announced twice.
 */
function Dot() {
  return (
    <>
      <span className="sr-only"> (already made)</span>
      <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full bg-orange-500" />
    </>
  );
}
