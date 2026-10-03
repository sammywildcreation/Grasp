/**
 * Turning what the reader selected into where read aloud should start and stop.
 *
 * The speaker takes offsets into `spokenText(pages)`, and a DOM selection has
 * none: it has nodes, and a position in whatever text those nodes carry. The
 * two do not line up, for the reason lib/highlight.ts opens with — what is on
 * screen went through `parsePageText` in the Text view and pdf.js's extraction
 * in the Document view, so **an offset into the rendered text means nothing in
 * the raw text**.
 *
 * So the selection is *re-found by its words*, never carried across by offset,
 * which is the rule search, the index and the reading highlight already follow.
 * Only the two ends are looked for — a few words at each — rather than the whole
 * selection: a selection can be a page long, and a long needle is exactly the
 * one most likely to hit a bullet marker or a page label that is on screen and
 * not in the stored text.
 *
 * **Which copy of the words.** "impact measurement" can appear five times on a
 * page, so a hit is chosen by how many copies came before the selection *on
 * screen* — the same count, applied to the raw text, and clamped. The same
 * move `locate` makes in ReadingHighlight.
 *
 * **It returns null rather than guess.** If the ends cannot be found, the caller
 * hides the two read items. Starting to read from somewhere the reader did not
 * choose is the same failure as a page number that is wrong.
 *
 * Pure, so it can be tested without a browser. The DOM half — turning a
 * `Selection` into the `SelectionSide`s below — is components/SelectionMenu.
 */
import { matchOffsets } from "./highlight";
import { PAGE_JOINER, wordSpans } from "./reading";
import type { PageText } from "./search";

/**
 * One end of a selection, as the page showed it.
 *
 * `rendered` is the page's text as it came off the screen and `offset` is where
 * the selection begins (for the start) or ends (for the end) inside it.
 */
export type SelectionSide = {
  page: number;
  rendered: string;
  offset: number;
};

/**
 * How many words to look for, tried in this order. Fewer only when more fail.
 *
 * **Never a lone word unless a lone word is all there is.** One common word is
 * a substring of half the page — "the" is inside "other" — so a single-word
 * needle finds *something* wherever it is looked for, and that is a wrong place
 * reported as a right one. A one-word selection still works: its group is one
 * word whatever the size asked for.
 */
const NEEDLE_WORDS = [8, 4, 2];

/**
 * How many words may be dropped from the outside edge of the selection.
 *
 * A selection can begin or end on something that is on screen and nowhere in
 * the stored text — a bullet marker, a glyph the extraction normalised.
 * Skipping up to three finds the first word that is real. (Page labels are
 * handled before this, by the caller: they are welded to the next word with no
 * separator, so skipping words would take the heading's first word with them.)
 */
const MAX_DROP = 3;

/** Where each page begins in `spokenText(pages)`. */
export function pageBases(pages: PageText[]): Map<number, number> {
  const bases = new Map<number, number>();
  let base = 0;
  for (const page of pages) {
    bases.set(page.page, base);
    base += page.text.length + PAGE_JOINER.length;
  }
  return bases;
}

/**
 * The raw span for `needle` that corresponds to the on-screen one.
 *
 * `before` says which on-screen hits come earlier than the selection's own;
 * their count is the index into the raw hits. Clamped, because whitespace
 * tolerance and a label or two mean the counts can legitimately differ.
 */
function pick(
  raw: string,
  rendered: string,
  needle: string,
  before: (span: [number, number]) => boolean,
): [number, number] | null {
  const rawSpans = matchOffsets(raw, needle);
  if (rawSpans.length === 0) return null;
  const nth = matchOffsets(rendered, needle).filter(before).length;
  return rawSpans[Math.min(nth, rawSpans.length - 1)];
}

/** Back to the start of the word a span begins inside. */
function snapBack(raw: string, index: number): number {
  let i = index;
  while (i > 0 && !/\s/.test(raw[i - 1])) i--;
  return i;
}

/** Forward to the end of the word a span ends inside. */
function snapForward(raw: string, index: number): number {
  let i = index;
  while (i < raw.length && !/\s/.test(raw[i])) i++;
  return i;
}

/**
 * Where the selection begins in the raw page text.
 *
 * `slice` is the part of the rendered text the selection covers on this page
 * and `offset` is where that slice starts in `rendered`.
 */
function locateStart(
  raw: string,
  rendered: string,
  slice: string,
  offset: number,
): number | null {
  const words = wordSpans(slice);

  for (let drop = 0; drop <= MAX_DROP && drop < words.length; drop++) {
    for (const n of NEEDLE_WORDS) {
      const group = words.slice(drop, drop + n);
      if (group.length === 0) continue;

      const first = group[0][0];
      const needle = slice.slice(first, group[group.length - 1][1]);
      const at = offset + first;
      const hit = pick(raw, rendered, needle, (s) => s[0] < at);
      if (hit) return snapBack(raw, hit[0]);
    }
  }
  return null;
}

/** Where the selection ends in the raw page text. Mirror of `locateStart`. */
function locateEnd(
  raw: string,
  rendered: string,
  slice: string,
  offset: number,
): number | null {
  const words = wordSpans(slice);

  for (let drop = 0; drop <= MAX_DROP && drop < words.length; drop++) {
    const stop = words.length - drop;
    for (const n of NEEDLE_WORDS) {
      const group = words.slice(Math.max(0, stop - n), stop);
      if (group.length === 0) continue;

      const last = group[group.length - 1][1];
      const needle = slice.slice(group[0][0], last);
      const at = offset + last;
      const hit = pick(raw, rendered, needle, (s) => s[1] < at);
      if (hit) return snapForward(raw, hit[1]);
    }
  }
  return null;
}

/**
 * The offsets into `spokenText(pages)` a selection means, or null.
 *
 * Both ends are snapped outward to a word boundary: a selection that begins
 * halfway through "measurement" is read from "measurement", because a voice
 * that says "ment" is not reading what was selected.
 */
export function spokenRange(
  pages: PageText[],
  start: SelectionSide,
  end: SelectionSide,
): { from: number; to: number } | null {
  const bases = pageBases(pages);
  const startRaw = pages.find((p) => p.page === start.page)?.text;
  const endRaw = pages.find((p) => p.page === end.page)?.text;
  const startBase = bases.get(start.page);
  const endBase = bases.get(end.page);
  if (
    startRaw === undefined ||
    endRaw === undefined ||
    startBase === undefined ||
    endBase === undefined
  ) {
    return null;
  }

  const samePage = start.page === end.page;

  const headSlice = samePage
    ? start.rendered.slice(start.offset, end.offset)
    : start.rendered.slice(start.offset);
  const tailSlice = samePage
    ? headSlice
    : end.rendered.slice(0, end.offset);
  const tailOffset = samePage ? start.offset : 0;

  const from = locateStart(startRaw, start.rendered, headSlice, start.offset);
  const to = locateEnd(endRaw, end.rendered, tailSlice, tailOffset);
  if (from === null || to === null) return null;

  const range = { from: startBase + from, to: endBase + to };
  return range.to > range.from ? range : null;
}
