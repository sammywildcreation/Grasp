import { coveringLabel } from "./page-range";

/**
 * What a running generation is doing, as the database names it.
 *
 * These are database values, not UI text — `activities.phase` has a check
 * constraint that lists exactly these. The words a reader sees are chosen in
 * `phaseLine` below and nowhere else, so changing one is a one-line edit and
 * never a migration. `phase-copy.test.mjs` fails if this list and the latest
 * constraint in `supabase/migrations` disagree.
 */
export const GENERATION_PHASES = [
  "summarising",
  "writing",
  "covering",
  "finishing",
] as const;

export type GenerationPhase = (typeof GENERATION_PHASES)[number];

/**
 * The line under an activity that is still being written, or null when there is
 * nothing to say and the caller should keep its own words.
 *
 * Summary: only the sweep has a line of its own — "Covering page 15 of 27" —
 * taken from the pages the server wrote before the call.
 *
 * Quiz: no copy yet, deliberately. The generating frame (380:14164) is being
 * transcribed and the words come from it, not from here. `phase_pages` holds
 * question numbers for a quiz, not pages, so it must never be passed to
 * `coveringLabel`.
 */
export function phaseLine(opts: {
  kind: "summary" | "quiz";
  phase: GenerationPhase | null;
  units: number[];
  pageCount: number | null;
}): string | null {
  const { kind, phase, units, pageCount } = opts;
  if (kind === "summary" && phase === "covering" && units.length > 0) {
    return coveringLabel(units, pageCount);
  }
  return null;
}
