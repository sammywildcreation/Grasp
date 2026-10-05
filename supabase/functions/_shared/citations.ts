/**
 * Citations.
 *
 * The rule from BUILD-PLAN section 6: the model never writes a page number. It
 * is given chunks with opaque IDs, it returns the ID it used, and this file
 * maps that ID back to a page. A model asked for a page number produces a
 * plausible-looking one; a model asked which chunk it used can be checked.
 *
 * Two properties make that check meaningful:
 *
 * 1. A chunk never spans a page boundary, so every chunk maps to exactly one
 *    page and the mapping is total. A long page becomes several chunks.
 * 2. Chunk IDs carry no page information. They are sequential across the whole
 *    document — c001, c002 — deliberately not "p12c3". If an ID encoded its
 *    page, the model could synthesise a citation by pattern rather than by
 *    reading, which is the exact failure the indirection exists to prevent.
 */

export type Page = { page: number; text: string };
export type Chunk = { id: string; page: number; text: string };

const SENTENCE_BREAK = /(?<=[.!?])\s+/;

/** Pad so IDs sort lexically and stay a fixed width in the prompt. */
function chunkId(n: number): string {
  return `c${String(n).padStart(3, "0")}`;
}

/**
 * Split each page into chunks of at most `maxChars`, breaking on sentence
 * boundaries where possible and hard-splitting a sentence that is longer than
 * a whole chunk on its own.
 */
export function chunkPages(pages: Page[], maxChars = 1200): Chunk[] {
  const chunks: Chunk[] = [];
  let n = 0;

  for (const { page, text } of pages) {
    const trimmed = (text ?? "").trim();
    if (!trimmed) continue; // A blank page produces no chunks, not an empty one.

    const pieces: string[] = [];
    let current = "";

    for (const sentence of trimmed.split(SENTENCE_BREAK)) {
      if (sentence.length > maxChars) {
        if (current) {
          pieces.push(current);
          current = "";
        }
        for (let i = 0; i < sentence.length; i += maxChars) {
          pieces.push(sentence.slice(i, i + maxChars));
        }
        continue;
      }

      if (!current) {
        current = sentence;
      } else if (current.length + 1 + sentence.length <= maxChars) {
        current = `${current} ${sentence}`;
      } else {
        pieces.push(current);
        current = sentence;
      }
    }
    if (current) pieces.push(current);

    for (const piece of pieces) {
      chunks.push({ id: chunkId(++n), page, text: piece });
    }
  }

  return chunks;
}

/** The chunks as the model sees them. IDs are the only handle it is given. */
export function renderChunks(chunks: Chunk[]): string {
  return chunks.map((c) => `[${c.id}]\n${c.text}`).join("\n\n");
}

export type ModelSection = { heading?: unknown; body?: unknown; chunk_id?: unknown };
export type Section = { heading: string; body: string; cite: { page: number } };
export type Rejection = { index: number; chunk_id: unknown; reason: string };

export type Resolved = {
  accepted: Section[];
  rejected: Rejection[];
  /** rejected / returned, or 0 when the model returned nothing. */
  rejectionRate: number;
};

/**
 * Turn what the model returned into sections carrying real page numbers, and
 * throw away anything that cites a chunk we never sent it.
 *
 * Every rejection reason is recorded rather than collapsed into a count, so a
 * climbing rate can be diagnosed and not merely noticed.
 */
export function resolveCitations(
  items: ModelSection[],
  chunks: Chunk[],
): Resolved {
  const pageById = new Map(chunks.map((c) => [c.id, c.page]));
  const accepted: Section[] = [];
  const rejected: Rejection[] = [];

  items.forEach((item, index) => {
    const { heading, body, chunk_id } = item;

    if (typeof chunk_id !== "string" || chunk_id.length === 0) {
      rejected.push({ index, chunk_id, reason: "missing chunk_id" });
      return;
    }
    if (!pageById.has(chunk_id)) {
      rejected.push({ index, chunk_id, reason: "unknown chunk_id" });
      return;
    }
    if (typeof heading !== "string" || !heading.trim()) {
      rejected.push({ index, chunk_id, reason: "missing heading" });
      return;
    }
    if (typeof body !== "string" || !body.trim()) {
      rejected.push({ index, chunk_id, reason: "missing body" });
      return;
    }

    accepted.push({
      heading: heading.trim(),
      body: body.trim(),
      cite: { page: pageById.get(chunk_id)! },
    });
  });

  const returned = items.length;
  return {
    accepted,
    rejected,
    rejectionRate: returned === 0 ? 0 : rejected.length / returned,
  };
}

/**
 * One batch of chunks, for a single model call.
 *
 * Chunking is deterministic, so every invocation rebuilds the identical list
 * and a cursor is enough to resume — there is no need to persist the chunks
 * themselves, and no way for the ids to drift between invocations.
 */
export function batchAt(chunks: Chunk[], cursor: number, size: number): Chunk[] {
  return chunks.slice(cursor, cursor + size);
}

/** Distinct pages a batch touches, for scaling how much to ask of it. */
export function pagesCovered(chunks: Chunk[]): number {
  return new Set(chunks.map((c) => c.page)).size;
}

/**
 * How many sections to ask for, given the pages a batch spans.
 *
 * **A batch may never be allowed fewer sections than it has pages.** That is
 * the invariant, and it is here rather than inline because breaking it is
 * silent: the model consolidates, a page goes unrepresented, and nothing
 * errors. It cost a 20-page document pages 13 and 14 before anyone noticed.
 *
 * Chunks never span a page, so a sparse document — one chunk per page, which
 * is most of what gets uploaded — puts eight pages in an eight-chunk batch.
 * The old rule was `min(6, ceil(pages * 1.5))`, which wanted twelve and
 * allowed six: two pages per batch could not be represented no matter what
 * the model did.
 *
 * The 1.5x ratio still governs dense documents, where several chunks share a
 * page and a page can carry more than one idea. One-per-page is only a floor.
 */
export function sectionsForBatch(pages: number): number {
  const wanted = Math.min(6, Math.ceil(pages * 1.5));
  return Math.max(1, pages, wanted);
}

/**
 * Group uncovered pages for the coverage sweep, so several share a model call
 * instead of costing a round trip each.
 *
 * Greedy, in page order. A group closes when adding the next page would pass
 * either cap, and **a page is never split across groups** — a page's chunks
 * travel together or the model is answering about half a page. A page whose
 * chunks alone exceed the chunk cap gets a group to itself rather than being
 * refused: it still has to be asked about.
 *
 * Pages with no chunks are dropped. They cannot be asked about, and they were
 * never counted as expected in the first place.
 */
export function groupSweepPages(
  pages: number[],
  chunks: Chunk[],
  maxPages = 6,
  maxChunks = 12,
): number[][] {
  const perPage = new Map<number, number>();
  for (const c of chunks) perPage.set(c.page, (perPage.get(c.page) ?? 0) + 1);

  const groups: number[][] = [];
  let current: number[] = [];
  let currentChunks = 0;

  for (const page of [...pages].sort((a, b) => a - b)) {
    const n = perPage.get(page) ?? 0;
    if (n === 0) continue;
    if (
      current.length > 0 &&
      (current.length >= maxPages || currentChunks + n > maxChunks)
    ) {
      groups.push(current);
      current = [];
      currentChunks = 0;
    }
    current.push(page);
    currentChunks += n;
  }
  if (current.length > 0) groups.push(current);
  return groups;
}

export type SweepOutcome = {
  page: number;
  /**
   * The model gave an explicit entry for this page — a section or a stated
   * "nothing here". False means it said nothing about the page at all, which
   * is not an answer: such a page is asked again by itself, and is never
   * reported as empty on the strength of silence.
   */
  answered: boolean;
  accepted: Section[];
};

/**
 * Read a multi-page sweep reply into one outcome per page that was asked about.
 *
 * Each page's section is resolved against **that page's own chunks only**,
 * exactly as the single-page sweep does. A section filed under page 13 that
 * cites a chunk from page 14 is rejected, not quietly credited to either — the
 * model attributed it to the wrong place, and attribution is the whole point.
 * Page keys that were not asked about are ignored, and a page keyed twice
 * takes its first entry.
 */
export function resolveSweepReply(
  reply: Record<string, unknown>,
  pages: number[],
  chunks: Chunk[],
): SweepOutcome[] {
  const entries = Array.isArray(reply.pages) ? reply.pages : [];
  const byPage = new Map<number, Record<string, unknown>>();
  for (const e of entries) {
    if (!e || typeof e !== "object") continue;
    const entry = e as Record<string, unknown>;
    const key = Number(entry.page);
    if (Number.isInteger(key) && !byPage.has(key)) byPage.set(key, entry);
  }

  return pages.map((page) => {
    const entry = byPage.get(page);
    if (!entry) return { page, answered: false, accepted: [] };

    const section = entry.section;
    if (!section || typeof section !== "object") {
      return { page, answered: true, accepted: [] };
    }

    const pageChunks = chunks.filter((c) => c.page === page);
    const { accepted } = resolveCitations([section as ModelSection], pageChunks);
    return { page, answered: true, accepted };
  });
}

/**
 * A page whose own extracted text is this short can credibly have nothing on it
 * — a cover page, a title page. Above it, "nothing to summarise" is a claim
 * about the reader's document that we have no evidence for, and the model saying
 * so is not evidence: the sweep prompt offers that exit and the model takes it
 * too readily.
 *
 * Deliberately conservative. Under-claiming costs a weaker sentence;
 * over-claiming tells someone their page is empty when they can see that it is
 * not.
 *
 * Defined once, here. The summary uses it to decide when it may say a page had
 * nothing in it; the quiz uses it to decide which chunks are long enough to be
 * asked about at all. Two meanings of one number — "this text is too short to
 * say much" — and a second copy would be the thing that drifts.
 */
export const EMPTY_PAGE_MAX_CHARS = 200;
