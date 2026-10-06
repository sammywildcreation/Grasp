/**
 * Cutting a document into slots, shared by every generator that owes one item
 * per equal slice of the document (the quiz, and the flashcards).
 *
 * Lifted out of quiz.ts. `askableChunks` is a verbatim move. `slotsThatFit` and
 * `groupSlots` differ only in being generic over `{ chunkIds }` instead of the
 * quiz's `Slot`. `cutSlices` is the slicing loop that was inline in
 * `allocateSlots`, extracted; what each generator hangs on a slice (a kind and a
 * level, or nothing) stays with that generator. Nothing here knows what a
 * question or a card is.
 */
import type { Chunk } from "./citations.ts";
import { EMPTY_PAGE_MAX_CHARS } from "./citations.ts";

/**
 * The chunks a question can honestly be asked about: those with more text than
 * `EMPTY_PAGE_MAX_CHARS`, the same floor under which the summary will not claim
 * a page has something on it. A shorter chunk is a stub — the 98 characters
 * left on the last page of a real document, a heading, a footer — and the model
 * declined it twice, correctly, when a slot landed on one.
 *
 * Known without a model call, which is the point: a chunk that cannot carry a
 * question is a fact about the document, and it belongs in what the reader is
 * told BEFORE they spend, not in a `partial` afterwards.
 */
export function askableChunks(chunks: Chunk[]): Chunk[] {
  return chunks.filter((c) => c.text.trim().length > EMPTY_PAGE_MAX_CHARS);
}

/**
 * Equal contiguous slices of `chunks`, as chunk ids: `n` of them, the first
 * `chunks.length % n` one chunk longer. The caller has already filtered to the
 * askable chunks and clamped `n` to their number.
 */
export function cutSlices(chunks: Chunk[], n: number): string[][] {
  const base = Math.floor(chunks.length / n);
  const rem = chunks.length % n;
  const out: string[][] = [];
  let at = 0;
  for (let i = 0; i < n; i++) {
    const size = base + (i < rem ? 1 : 0);
    out.push(chunks.slice(at, at + size).map((c) => c.id));
    at += size;
  }
  return out;
}

/**
 * How many slots, starting at `from`, fit in one call without passing
 * `maxChunks` chunks of text or `maxSlots` questions. At least one: a slot
 * bigger than the cap still has to be asked about.
 *
 * Two caps because they bound different things. Chunks bound what goes IN; the
 * number of slots bounds what comes OUT, and a reply that outgrows its ceiling
 * is truncated and redone, which is paid for twice. The first real run wrote
 * 3139 output tokens for five slots against a 4000 ceiling, while a chunk cap
 * alone would have let a dense document put seven or more in one call.
 */
export function slotsThatFit<S extends { chunkIds: string[] }>(
  slots: S[],
  from: number,
  maxChunks: number,
  maxSlots = Number.POSITIVE_INFINITY,
): number {
  let total = 0;
  let count = 0;
  for (let i = from; i < slots.length; i++) {
    const n = slots[i].chunkIds.length;
    if (count > 0 && (total + n > maxChunks || count >= maxSlots)) break;
    total += n;
    count += 1;
  }
  return count;
}

/** Contiguous groups of slots, each within the chunk and slot caps. */
export function groupSlots<S extends { chunkIds: string[] }>(
  slots: S[],
  maxChunks: number,
  maxSlots = Number.POSITIVE_INFINITY,
): S[][] {
  const groups: S[][] = [];
  for (let i = 0; i < slots.length; ) {
    const size = slotsThatFit(slots, i, maxChunks, maxSlots);
    groups.push(slots.slice(i, i + size));
    i += size;
  }
  return groups;
}
