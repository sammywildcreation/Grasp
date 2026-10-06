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
 * **A selected chip is `fill/primary` with `text/on-primary` ink, icon included**
 * (Sam, 6 Oct 2026). It was an `orange/500` outline on the strength of a locked rule
 * against marking selection with a grey fill, which reads as disabled. An orange
 * outline beside grey-outlined chips turned out too weak to carry selection, so the
 * ground is filled. The rule against grey still stands: grey means disabled.
 *
 * **A chip for something already made carries a dot.** Three identical chips
 * cannot tell a reader whether a summary is waiting or whether tapping would start
 * one — which is the question the Library row's chips answer everywhere else. A
 * dot rather than a fill, because a fill now means *selected*. On a selected chip
 * the dot takes the ink colour, since orange on orange is no dot at all.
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
}: {
  selected: Activity | null;
  /** Activities that already exist for this source. */
  made?: Activity[];
  /** Optional so the style guide can render the row: it is a Server Component. */
  onSelect?: (activity: Activity) => void;
  /** The row's own padding: the mobile bar insets it, the desktop panel does not. */
  className?: string;
}) {
  const base =
    "flex shrink-0 items-center gap-2 rounded-full border px-3.5 py-2 text-ui-label transition-colors";

  return (
    <div
      className={`flex gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${className}`}
    >
      {ORDER.map((activity) => {
        const on = selected === activity;
        return (
          <button
            key={activity}
            type="button"
            aria-pressed={on}
            onClick={() => onSelect?.(activity)}
            className={`${base} ${
              on
                ? "border-fill-primary bg-fill-primary text-text-on-primary"
                : "border-stroke-soft-200 bg-bg-white-0 text-text-strong-950"
            }`}
          >
            <FeatureIcon feature={activity} className="size-4" />
            {LABEL[activity]}
            {made.includes(activity) ? <Dot on={on} /> : null}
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
function Dot({ on }: { on: boolean }) {
  return (
    <>
      <span className="sr-only"> (already made)</span>
      <span
        aria-hidden="true"
        className={`size-1.5 shrink-0 rounded-full ${on ? "bg-text-on-primary" : "bg-orange-500"}`}
      />
    </>
  );
}
