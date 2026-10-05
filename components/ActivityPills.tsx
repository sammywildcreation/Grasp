"use client";

import { Icon } from "./Icon";

/**
 * The activity row under the mobile top bar, from "Source — Mobile · 1"
 * (5727:3802). Quiz, Flashcards, Summary.
 *
 * **None is selected on arrival** and nothing is generated until one is
 * tapped — that is the locked behaviour, not a loading state.
 *
 * A selected pill takes an orange/500 outline with an orange icon and label
 * and its fill unchanged. It is never marked by filling it grey, which reads
 * as disabled — the same trap the design calls out.
 *
 * Quiz opens the quiz view (the setup form when there is no quiz). Flashcards is
 * Phase 3: rendered because the row is drawn with three, and disabled because
 * pressing it would do nothing — the same call as the two source boxes on Home
 * and the social buttons on auth.
 *
 * **A pill for something already made carries a dot.** Three identical pills
 * cannot tell a phone reader whether a summary is waiting or whether tapping
 * would start one — which is the question the Library row's chips answer
 * everywhere else. A dot rather than a fill: the locked rule is that a filled
 * pill reads as disabled, and that applies to "already made" for the same
 * reason it applies to "selected".
 */
export type Activity = "quiz" | "flashcards" | "summary";

export function ActivityPills({
  selected,
  made = [],
  onSelect,
}: {
  selected: Activity | null;
  /** Activities that already exist for this source. */
  made?: Activity[];
  /** Optional so the style guide can render the row: it is a Server Component. */
  onSelect?: (activity: Activity) => void;
}) {
  const base =
    "flex shrink-0 items-center gap-2 rounded-full border px-3.5 py-2 text-ui-label transition-colors";

  return (
    <div className="flex gap-2 overflow-x-auto px-4 py-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      <button
        type="button"
        aria-pressed={selected === "quiz"}
        onClick={() => onSelect?.("quiz")}
        className={`${base} ${
          selected === "quiz"
            ? "border-orange-500 bg-bg-white-0 text-orange-500"
            : "border-stroke-soft-200 bg-bg-white-0 text-text-strong-950"
        }`}
      >
        <Icon name="file-02" className="size-4" />
        Quiz
        {made.includes("quiz") ? <Dot /> : null}
      </button>

      <button
        type="button"
        disabled
        title="Not available yet"
        className={`${base} cursor-not-allowed border-stroke-soft-200 bg-bg-white-0 text-text-soft-400`}
      >
        <Icon name="copy-link" className="size-4" />
        Flashcards
        {made.includes("flashcards") ? <Dot /> : null}
      </button>

      <button
        type="button"
        aria-pressed={selected === "summary"}
        onClick={() => onSelect?.("summary")}
        className={`${base} ${
          selected === "summary"
            ? "border-orange-500 bg-bg-white-0 text-orange-500"
            : "border-stroke-soft-200 bg-bg-white-0 text-text-strong-950"
        }`}
      >
        <Icon name="play-list" className="size-4" />
        Summary
        {made.includes("summary") ? <Dot /> : null}
      </button>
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
      <span
        aria-hidden="true"
        className="size-1.5 shrink-0 rounded-full bg-orange-500"
      />
    </>
  );
}
