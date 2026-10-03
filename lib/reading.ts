/**
 * What read aloud highlights: the sentence being spoken, and the word in it.
 *
 * **The sentence is the unit, not the chunk.** A chunk is a workaround for an
 * engine that truncates a long utterance — 200 characters, cut wherever that
 * lands — and "chunk 7 of 46" is an engineering artifact leaking onto the
 * screen. The frames highlight a band bigger than a word and count in
 * sentences, which is a unit a reader recognises and one the text itself
 * defines. The two agree more often than not, because `chunkForSpeech` already
 * prefers a sentence end when one is in range; where they disagree, this is
 * the one worth showing.
 *
 * **Sentences are computed per page**, which is what makes the rest of this
 * simple: a sentence can never span a page, so a highlight never has to be
 * painted across two page elements that may not both be rendered.
 *
 * Everything here is pure. The DOM half — finding this sentence on screen in
 * whichever view is being read — is lib/highlight.ts and ReadingHighlight.
 */
import type { PageText } from "./search";

/** What `spokenText` puts between two pages. Offsets depend on it. */
export const PAGE_JOINER = "\n\n";

/**
 * Fired when the reader has asked to be taken somewhere — pressing Read Aloud,
 * or dragging the scrubber. Follow mode switches back on.
 *
 * An event rather than a prop for the same reason SOURCE_PAGE_EVENT is one:
 * the scrubber is inside the read-aloud bar and the highlighter is a sibling
 * of the document, and threading a callback between them would couple two
 * components for one interaction.
 */
export const READ_FOLLOW_EVENT = "grasp:read-follow";

/**
 * How far below the sticky chrome follow mode keeps the sentence being read.
 *
 * The status pill is pinned in the top-left of the reading pane, under the
 * chrome: 16px of air, 32px of pill, 12px more. Without this the sentence that
 * follow mode scrolls to the top of the pane is exactly the one the pill would
 * sit over. It is a property of follow mode in its own right, which is why it
 * is named for what it keeps clear and not for the pill.
 */
export const STATUS_PILL_ROOM = 44;

/** The words in the pill. Both strings are drawn: `5636:7372` and 4c. */
export function statusLabel(
  fromSelection: boolean,
  sentence: number,
  total: number,
): string {
  const lead = fromSelection ? "Reading from your selection" : "Reading";
  return `${lead} · sentence ${sentence} of ${total}`;
}

/** A span of text, and where it starts and ends in the string it came from. */
export type Span = { text: string; start: number; end: number };

export type ReadingUnit = {
  /** 1-based page this sentence sits on. */
  page: number;
  /** Offsets into the whole spoken document — what the speaker reports. */
  start: number;
  end: number;
  /** The same span as offsets into that page's own text. */
  pageStart: number;
  pageEnd: number;
  text: string;
};

/**
 * The document as read aloud reads it.
 *
 * Exported so the text handed to `speak()` and the offsets `readingUnits`
 * computes cannot come from two different joins. They were the same expression
 * written twice for one commit, which is exactly how a highlight ends up one
 * page out.
 */
export function spokenText(pages: PageText[]): string {
  return pages.map((p) => p.text).join(PAGE_JOINER);
}

/**
 * Sentences, by their terminators — and never across a paragraph break.
 *
 * **A blank line ends a sentence even with no full stop before it**, and that
 * is not a nicety. Headings are rarely punctuated, so on terminators alone the
 * first unit of a page is "Introduction" welded to the whole paragraph under
 * it: a band covering a heading and five lines, where the frame draws one.
 * It broke the word mark too — the rendered text has no separator between two
 * elements, so "Introduction" and "Impact" arrive as one word, the word counts
 * disagree and `alignedWordSpans` refuses. Both of those were measured in a
 * browser before this rule existed.
 *
 * A blank line is structure the extraction genuinely recovers — it is the same
 * signal `parsePageText` splits paragraphs on — rather than something inferred.
 * A single newline is not used: telling a heading from a wrapped line needs the
 * heading rule in lib/document-text.ts, and duplicating that here would give
 * two places to disagree about what a heading is.
 *
 * Otherwise deliberately a plain rule with no abbreviation heuristic. "Dr."
 * and "e.g." will end a sentence early and the band will briefly be short —
 * which is a band of the wrong length, not a claim about the document.
 * Guessing which full stops are real is the same class of invention as
 * guessing at headings.
 *
 * Text after the last break is a sentence too: most pages do not end on a
 * terminator, and dropping the tail would leave the last paragraph
 * unhighlightable.
 */
export function sentenceSpans(text: string): Span[] {
  const spans: Span[] = [];
  const terminator = /[.!?…]+["'”’)\]]*(?=\s|$)|\n[ \t]*\n/g;
  let cursor = 0;

  const push = (from: number, to: number) => {
    const lead = text.slice(from, to).search(/\S/);
    if (lead === -1) return;
    const start = from + lead;
    const trimmed = text.slice(start, to).trimEnd();
    if (trimmed.length === 0) return;
    spans.push({ text: trimmed, start, end: start + trimmed.length });
  };

  for (const match of text.matchAll(terminator)) {
    if (match.index === undefined) continue;
    const end = match.index + match[0].length;
    push(cursor, end);
    cursor = end;
  }
  push(cursor, text.length);

  return spans;
}

/** Every sentence in the document, carrying both sets of offsets. */
export function readingUnits(pages: PageText[]): ReadingUnit[] {
  const units: ReadingUnit[] = [];
  let base = 0;

  for (const page of pages) {
    for (const span of sentenceSpans(page.text)) {
      units.push({
        page: page.page,
        start: base + span.start,
        end: base + span.end,
        pageStart: span.start,
        pageEnd: span.end,
        text: span.text,
      });
    }
    base += page.text.length + PAGE_JOINER.length;
  }

  return units;
}

/**
 * Which sentence an offset is in, or the one it is about to reach.
 *
 * The first unit whose end is past the offset, so an offset in the whitespace
 * between two sentences reports the one coming rather than the one just
 * finished — which is what a reader following along expects to see marked.
 */
export function unitAtOffset(units: ReadingUnit[], offset: number): number {
  if (units.length === 0) return -1;

  let lo = 0;
  let hi = units.length - 1;
  let found = units.length - 1;

  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (units[mid].end > offset) {
      found = mid;
      hi = mid - 1;
    } else {
      lo = mid + 1;
    }
  }

  return found;
}

/**
 * Every run of non-whitespace, as [start, end) pairs.
 *
 * `breaks` are offsets where a line ended without leaving any whitespace
 * behind (pdf.js's `<br>`). A run with one strictly inside it is two words
 * welded by the line end, and is split there. A break at a run's edge, or
 * beside whitespace that already separates, changes nothing.
 */
export function wordSpans(
  text: string,
  breaks: readonly number[] = [],
): [number, number][] {
  const spans: [number, number][] = [];
  for (const match of text.matchAll(/\S+/g)) {
    if (match.index === undefined) continue;
    const end = match.index + match[0].length;
    let from = match.index;
    for (const at of breaks) {
      if (at > from && at < end) {
        spans.push([from, at]);
        from = at;
      }
    }
    spans.push([from, end]);
  }
  return spans;
}

/** Which word an offset is in, or the one it is about to reach. */
export function wordIndexAt(text: string, offset: number): number {
  const spans = wordSpans(text);
  for (let i = 0; i < spans.length; i++) {
    if (spans[i][1] > offset) return i;
  }
  return spans.length - 1;
}

/**
 * Where each of `raw`'s words is inside `rendered` — or null, meaning don't.
 *
 * `raw` is the sentence as stored; `rendered` is the same sentence as it came
 * off the screen, which is not the same string. pdf.js puts each text item in
 * its own span with no separator between them, so a word it split in half
 * arrives whole ("measure" + "ment") and a space that fell on a span boundary
 * disappears, welding two words into one ("impactmeasurement").
 *
 * The first case is harmless — same word count, same order, and the rendered
 * word's own offsets are the ones wanted. **The second changes the word
 * count**, and from then on every index is off by one. That is the drift that
 * makes a word-level highlight worse than none, so the word count is the
 * check: agree and the alignment is exact, disagree and the caller falls back
 * to marking the whole sentence.
 *
 * `breaks` (offsets into `rendered`) split words that a line end welded; see
 * `wordSpans`. Without them a wrapped sentence always disagrees.
 *
 * Returns the rendered spans, which is the answer: raw word i is rendered
 * span i.
 */
export function alignedWordSpans(
  raw: string,
  rendered: string,
  breaks: readonly number[] = [],
): [number, number][] | null {
  const from = wordSpans(raw);
  const to = wordSpans(rendered, breaks);
  if (from.length === 0 || from.length !== to.length) return null;
  return to;
}

/**
 * How many times `needle` appears in `haystack` before index `before`.
 *
 * A sentence is not guaranteed unique on its page — a heading repeated in a
 * running header, a one-word line — so "find this sentence on screen" has to
 * say *which* one. Same problem search solved for its hits, same answer.
 */
export function occurrenceOf(
  haystack: string,
  needle: string,
  before: number,
): number {
  if (needle.length === 0) return 0;
  let count = 0;
  let at = haystack.indexOf(needle);
  while (at !== -1 && at < before) {
    count++;
    at = haystack.indexOf(needle, at + 1);
  }
  return count;
}
