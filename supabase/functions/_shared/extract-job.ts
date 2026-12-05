/**
 * The decisions behind extracting a PDF across invocations (5 Dec 2026). Pure and dependency-free, so each is tested without a PDF or a database; the Edge Function is the glue.
 *
 * WHY IT IS SPLIT. An Edge Function worker gets 2 seconds of CPU (not configurable, the same on every plan). Reading a dense 454-page book costs about 7 seconds of CPU,
 * so one invocation cannot do it. The per-page work (the text items and the font weights) goes in batches, each a separate invocation that hands over to the next; the
 * work that needs the whole document (body size, running headers, page-number furniture) happens once, at the end, in the invocation that read the last page.
 */
import { RUNNING_WINDOW_MS } from "./claim.ts";

/**
 * How long a batch keeps reading pages, measured from the moment the file is in hand (so the download, which is waiting and not CPU, does not eat it). Inside the page loop
 * nothing waits on the network, so elapsed time is CPU time, which is why a time budget adapts to whatever hardware this runs on and a page count could not.
 * 2 s is the worker's CPU limit; 1 s leaves the rest for opening the file, the staging write and the hand-over that come after the loop stops, and for the one page that can
 * run past the budget (a batch always finishes the page it is on). UNTUNED against Supabase's own hardware: the log line each batch writes carries the numbers to tune it from.
 */
export const BATCH_BUDGET_MS = 1000;

/** The most pages one batch reads, so a run of near-empty pages cannot make one request carry thousands of staged rows. */
export const BATCH_MAX_PAGES = 100;

/** Rows per write when the finished document is saved. */
export const WRITE_CHUNK = 100;

/** Whether a batch should stop reading. It always reads at least one page, or a slow worker would hand over for ever without moving. */
export function batchShouldStop(elapsedMs: number, pagesRead: number, budgetMs = BATCH_BUDGET_MS, maxPages = BATCH_MAX_PAGES): boolean {
  if (pagesRead < 1) return false;
  return pagesRead >= maxPages || elapsedMs >= budgetMs;
}

/**
 * A page's text exactly as `unpdf.extractText` writes it (read from unpdf 0.12.1: the items that have a string, each followed by a newline where pdf.js says a line ended).
 * Building it from the items the layout pass already has is what lets the separate extractText pass go: that pass read every page a second time and was a third of the CPU.
 */
export function plainTextOf(items: { str: string; hasEOL: boolean }[]): string {
  return items.map((i) => i.str + (i.hasEOL ? "\n" : "")).join("");
}

export type SourceRun = { status: string; updated_at: string | null; extract_run_id: string | null; extract_cursor: number | null };

export type StartPlan =
  | { action: "refuse" }
  | { action: "claim"; startAt: number; resume: boolean };

/**
 * What a request to extract does with the row it finds.
 *  - A run touched inside the window is alive: refuse (the caller answers it as "already running", like a generator does).
 *  - A run that went quiet past the window, and has a run id and a cursor, died mid-extraction: resume from the cursor, because the pages before it are staged.
 *  - Anything else (a new upload, a failed one, a run from before this existed) starts again from page 1 and clears what was staged.
 */
export function planStart(row: SourceRun, now = Date.now(), windowMs = RUNNING_WINDOW_MS): StartPlan {
  if (row.status === "processing") {
    const touched = row.updated_at ? Date.parse(row.updated_at) : NaN;
    if (Number.isFinite(touched) && now - touched < windowMs) return { action: "refuse" };
    if (row.extract_run_id && Number.isInteger(row.extract_cursor) && (row.extract_cursor as number) >= 1) {
      return { action: "claim", startAt: row.extract_cursor as number, resume: true };
    }
  }
  return { action: "claim", startAt: 1, resume: false };
}

/** The filter that makes the claim ONE conditional statement: not a processing row that was touched since the cutoff. */
export function claimFilter(cutoffIso: string): string {
  return `status.neq.processing,updated_at.lt.${cutoffIso}`;
}
