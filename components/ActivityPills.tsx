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
 * Quiz and Flashcards are Phase 3. They are rendered because the row is drawn
 * with three, and disabled because pressing one would do nothing: the same
 * call as the two source boxes on Home and the social buttons on auth.
 */
export type Activity = "quiz" | "flashcards" | "summary";

export function ActivityPills({
  selected,
  onSelect,
}: {
  selected: Activity | null;
  onSelect: (activity: Activity) => void;
}) {
  const base =
    "flex shrink-0 items-center gap-2 rounded-full border px-3.5 py-2 text-ui-label transition-colors";

  return (
    <div className="flex gap-2 overflow-x-auto px-4 py-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {(["quiz", "flashcards"] as const).map((kind) => (
        <button
          key={kind}
          type="button"
          disabled
          title="Not available yet"
          className={`${base} cursor-not-allowed border-stroke-soft-200 bg-bg-white-0 text-text-soft-400`}
        >
          <Icon name={kind === "quiz" ? "file-02" : "copy-link"} className="size-4" />
          {kind === "quiz" ? "Quiz" : "Flashcards"}
        </button>
      ))}

      <button
        type="button"
        aria-pressed={selected === "summary"}
        onClick={() => onSelect("summary")}
        className={`${base} ${
          selected === "summary"
            ? "border-orange-500 bg-bg-white-0 text-orange-500"
            : "border-stroke-soft-200 bg-bg-white-0 text-text-strong-950"
        }`}
      >
        <Icon name="play-list" className="size-4" />
        Summary
      </button>
    </div>
  );
}
