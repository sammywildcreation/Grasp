/**
 * Which of the three reasons a Chapters tab is empty (11 Nov 2026). They are different facts and must not share a sentence:
 *
 *   asked, and the model found nothing worth dividing   -> "none"      a judgement (`chapters` is `[]`, the run's `nothing_to_divide`)
 *   never asked, because the recording is too short     -> "too_short" a fact about the material (the run's `skipped_too_short`)
 *   asked and it failed, or never asked for another reason -> "failed" the existing "couldn't divide" wording
 *
 * `chapters` alone cannot tell the last two apart (both are stored as null), so the page reads the RUN's `chapters_outcome` (the code
 * `transcribe-source` records where it is decided) and hands it here. A transcript with no recorded outcome (one made before outcomes were recorded)
 * is "failed", which is what it always said: nothing is claimed that the record does not support. `skipped_too_long` and `skipped_no_key` are
 * also "never asked", but neither is the reader's material being short, so they stay the failure wording rather than getting a sentence they
 * did not earn.
 */
export type ChaptersEmptyKind = "none" | "too_short" | "failed";

export const CHAPTERS_TOO_SHORT_OUTCOME = "skipped_too_short";

export function chaptersEmptyKind(chapters: readonly unknown[] | null, outcome: string | null | undefined): ChaptersEmptyKind {
  if (chapters !== null) return "none";
  return outcome === CHAPTERS_TOO_SHORT_OUTCOME ? "too_short" : "failed";
}

/** The run a transcript row embeds comes back as an object or, depending on the PostgREST version, a one-element array: both are read. */
export function readChaptersOutcome(embedded: unknown): string | null {
  const run = Array.isArray(embedded) ? embedded[0] : embedded;
  const outcome = (run as { chapters_outcome?: unknown } | null | undefined)?.chapters_outcome;
  return typeof outcome === "string" && outcome.length > 0 ? outcome : null;
}
