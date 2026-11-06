/**
 * What a saved summary section cites, and what the reader is shown for it.
 *
 * A document's section cites a page. A recording's cites the stretch of audio it came from, as real times
 * (written by the generation step: a unit number never leaves it, see supabase/functions/_shared/transcript-units.ts).
 * The two are different shapes on purpose and this is the one place that decides which chip a cite earns.
 *
 * STANDING RULE: a reader never sees a page number for a recording. So the rule is enforced here by the shape of the
 * answer and not left to each caller: for a recording a page cite earns NOTHING (it is not rendered as a page), and for
 * a document a time cite earns nothing. If a page cite ever reached a recording's summary, the reader would see no chip
 * rather than a wrong one.
 */
export type PageCite = { page: number };
export type TimeCite = { start_ms: number; end_ms: number };
export type SectionCite = PageCite | TimeCite;

export type ChipFor = { kind: "page"; page: number } | { kind: "time"; startMs: number; endMs: number };

export const isPageCite = (c: unknown): c is PageCite =>
  !!c && typeof c === "object" && typeof (c as PageCite).page === "number" && Number.isFinite((c as PageCite).page);

export const isTimeCite = (c: unknown): c is TimeCite =>
  !!c &&
  typeof c === "object" &&
  typeof (c as TimeCite).start_ms === "number" &&
  typeof (c as TimeCite).end_ms === "number" &&
  Number.isFinite((c as TimeCite).start_ms) &&
  Number.isFinite((c as TimeCite).end_ms);

export function chipFor(cite: unknown, recording: boolean): ChipFor | null {
  if (recording) return isTimeCite(cite) ? { kind: "time", startMs: cite.start_ms, endMs: cite.end_ms } : null;
  return isPageCite(cite) ? { kind: "page", page: cite.page } : null;
}

/** The pages a document's sections cover. A time cite is not a page and is never counted as one. */
export function coveredPages(sections: Array<{ cite: unknown }>): number[] {
  return sections.map((s) => s.cite).filter(isPageCite).map((c) => c.page);
}
