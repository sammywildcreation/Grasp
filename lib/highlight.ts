/**
 * Painting a range of a page's text, wherever that text happens to be split.
 *
 * Built as a primitive rather than as part of search, because **read aloud
 * reuses it**: highlighting the word being spoken is the same problem as
 * highlighting a hit, moving faster. Anything it cannot do here it will not be
 * able to do there either.
 *
 * Two things make it awkward, and both are handled from the start:
 *
 * **A match is split across elements.** The PDF text layer is one span per
 * text item — pdf.js decides where those fall, and it is happy to split a
 * single word across two. The Text view is paragraphs, headings and list
 * items. Either way a phrase routinely starts in one node and ends in
 * another, so a range has to be built across nodes rather than inside one.
 *
 * **The rendered text does not match the raw text.** Search matches against
 * `source_pages.text`; what is on screen went through `parsePageText` in the
 * Text view, and through pdf.js's own extraction in the Document view. Offsets
 * from one are meaningless in the other. So a match is *re-found* in the
 * rendered text by its string, not carried across as an offset.
 *
 * **Nothing here mutates the DOM.** Wrapping matches in `<mark>` would fight
 * pdf.js, which owns and rebuilds the text layer, and would be far too slow
 * for read-aloud to move a highlight word by word. The CSS Custom Highlight
 * API paints a Range without touching the tree, which is exactly the job.
 */

/** Where an offset range lands once the text is split across nodes. */
export type Located = {
  startIndex: number;
  startOffset: number;
  endIndex: number;
  endOffset: number;
};

/**
 * Which nodes an offset range falls across, given each node's length.
 *
 * This is the whole "split across spans" problem, kept pure so it can be
 * tested without a browser. Offsets are into the concatenation of the nodes,
 * in order; `end` is exclusive.
 *
 * Empty text nodes are real and common — pdf.js emits them — so a boundary
 * landing on one must not stop there, or the range collapses to nothing.
 */
export function locateRange(
  lengths: number[],
  start: number,
  end: number,
): Located | null {
  if (start < 0 || end <= start) return null;

  const total = lengths.reduce((sum, n) => sum + n, 0);
  if (start >= total) return null;
  const stop = Math.min(end, total);

  let startIndex = -1;
  let startOffset = 0;
  let endIndex = -1;
  let endOffset = 0;
  let seen = 0;

  for (let i = 0; i < lengths.length; i++) {
    const length = lengths[i];
    const from = seen;
    const to = seen + length;

    // `start < to` rather than `<=`: a start exactly on a boundary belongs to
    // the node that follows, not the empty tail of the one before.
    if (startIndex === -1 && length > 0 && start < to) {
      startIndex = i;
      startOffset = start - from;
    }
    // `stop <= to` with `stop > from`: the end belongs to the node it falls
    // inside, and a zero-length node can never be it.
    if (startIndex !== -1 && length > 0 && stop > from && stop <= to) {
      endIndex = i;
      endOffset = stop - from;
      break;
    }

    seen = to;
  }

  if (startIndex === -1 || endIndex === -1) return null;
  return { startIndex, startOffset, endIndex, endOffset };
}

/**
 * A pattern for re-finding a matched phrase in rendered text.
 *
 * Whitespace in the needle matches **zero or more** whitespace characters, not
 * one or more, and that is deliberate. Text nodes are concatenated exactly as
 * they are, with no separator inserted between them, so:
 *
 * - a phrase broken across two spans reads as "impactmeasurement", and
 *   "impact measurement" still finds it (the space matches nothing);
 * - a word pdf.js split mid-way reads as "measurement" anyway, and is found;
 * - a phrase with a real line break in it is found too.
 *
 * Inserting a separator between nodes instead would fix the first case and
 * break the second, because a word split across spans would gain a space that
 * is not in anybody's search box.
 */
export function renderedPattern(needle: string): RegExp {
  const escaped = needle
    .trim()
    .split(/\s+/)
    .map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .join("\\s*");
  return new RegExp(escaped, "gi");
}

/**
 * Four registries, two owners.
 *
 * Search and read aloud can both be marking the same page at once — on a phone
 * the search field stays in the toolbar while the reading runs — so they are
 * separate names with separate clears, and neither can take the other's marks
 * off the page.
 *
 * **Paint order is declared, not inherited from insertion order.** The
 * registry is a map and `set` moves a name to the end of it, so a highlight
 * repainted every word would climb above everything else within a second.
 * `Highlight.priority` says what sits on top and means it: the hit you
 * deliberately navigated to, then the word being spoken, then the sentence
 * band, then the other search hits.
 */
export const FIND_HIGHLIGHT = "grasp-find";
export const FIND_CURRENT_HIGHLIGHT = "grasp-find-current";
export const READ_HIGHLIGHT = "grasp-read";
export const READ_WORD_HIGHLIGHT = "grasp-read-word";
/** A pasted text's cited PART, marked for a moment when a "Part N" chip takes the reader to it (12 Nov 2026). Never read aloud's or search's. */
export const CITE_HIGHLIGHT = "grasp-cite";

const PRIORITY: Record<string, number> = {
  [FIND_HIGHLIGHT]: 0,
  [CITE_HIGHLIGHT]: 0,
  [READ_HIGHLIGHT]: 1,
  [READ_WORD_HIGHLIGHT]: 2,
  [FIND_CURRENT_HIGHLIGHT]: 3,
};

/** True when this browser can paint a range without touching the DOM. */
export function canHighlight(): boolean {
  return (
    typeof CSS !== "undefined" &&
    "highlights" in CSS &&
    typeof Highlight !== "undefined"
  );
}

/**
 * Every text node under an element, with the concatenated text they form.
 *
 * `breaks` are the offsets in that text where a `<br>` sat. pdf.js ends each
 * line with `<br role="presentation">`, which is not a text node, so the last
 * word of one line and the first of the next arrive welded together. `text`,
 * `nodes` and `lengths` are untouched by this — search, the index and the
 * selection menu all key off them — and `breaks` is the extra fact that lets a
 * word counter split the weld.
 */
export function collectText(container: Element): {
  text: string;
  nodes: Text[];
  lengths: number[];
  breaks: number[];
} {
  const walker = document.createTreeWalker(
    container,
    NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT,
  );
  const nodes: Text[] = [];
  const lengths: number[] = [];
  const breaks: number[] = [];
  let text = "";

  let node = walker.nextNode();
  while (node) {
    if (node.nodeType === Node.TEXT_NODE) {
      const data = (node as Text).data;
      nodes.push(node as Text);
      lengths.push(data.length);
      text += data;
    } else if (node.nodeName === "BR") {
      breaks.push(text.length);
    }
    node = walker.nextNode();
  }

  return { text, nodes, lengths, breaks };
}

/** A DOM Range over an offset span of an element's text, or null. */
export function rangeFor(
  nodes: Text[],
  lengths: number[],
  start: number,
  end: number,
): Range | null {
  const at = locateRange(lengths, start, end);
  if (!at) return null;

  const range = document.createRange();
  range.setStart(nodes[at.startIndex], at.startOffset);
  range.setEnd(nodes[at.endIndex], at.endOffset);
  return range;
}

/**
 * Every place `needle` appears in already-collected text, as [start, end)
 * pairs into that text.
 *
 * Separate from `rangesFor` because read aloud needs the offsets and not just
 * the Ranges: having located a sentence it then marks one word *inside* that
 * span, which is arithmetic on the window rather than a second search of the
 * whole page.
 */
export function matchOffsets(text: string, needle: string): [number, number][] {
  if (!needle.trim()) return [];
  const spans: [number, number][] = [];
  for (const match of text.matchAll(renderedPattern(needle))) {
    if (match.index === undefined || match[0].length === 0) continue;
    spans.push([match.index, match.index + match[0].length]);
  }
  return spans;
}

/**
 * Every place `needle` appears in an element's rendered text, as Ranges.
 *
 * Used by search and by the index's scroll-to-heading, which is why it takes a
 * needle rather than a match: the caller knows what it is looking for, not
 * where it ended up on screen.
 */
export function rangesFor(container: Element, needle: string): Range[] {
  if (!needle.trim()) return [];
  const { text, nodes, lengths } = collectText(container);
  const ranges: Range[] = [];

  for (const [start, end] of matchOffsets(text, needle)) {
    const range = rangeFor(nodes, lengths, start, end);
    if (range) ranges.push(range);
  }

  return ranges;
}

/**
 * Paint a set of ranges under a highlight name, replacing whatever was there.
 *
 * Returns false where the API is missing, so a caller can still scroll to the
 * match and say plainly that it cannot mark it, rather than appearing to do
 * nothing.
 */
export function paint(name: string, ranges: Range[]): boolean {
  if (!canHighlight()) return false;
  const registry = (CSS as unknown as { highlights: Map<string, unknown> })
    .highlights;
  if (ranges.length === 0) {
    registry.delete(name);
    return true;
  }
  const highlight = new Highlight(...ranges);
  // `priority` is in the spec and in Chrome; the cast is because the DOM types
  // this project ships with predate it.
  (highlight as unknown as { priority: number }).priority = PRIORITY[name] ?? 0;
  registry.set(name, highlight);
  return true;
}

function drop(...names: string[]) {
  if (!canHighlight()) return;
  const registry = (CSS as unknown as { highlights: Map<string, unknown> })
    .highlights;
  for (const name of names) registry.delete(name);
}

/** Take search's marks off the page. Leaves read aloud's alone. */
export function clearFind() {
  drop(FIND_HIGHLIGHT, FIND_CURRENT_HIGHLIGHT);
}

/** Take read aloud's marks off the page. Leaves search's alone. */
export function clearReading() {
  drop(READ_HIGHLIGHT, READ_WORD_HIGHLIGHT);
}

/** Take the cited part's mark off the page. Leaves search's and read aloud's alone. */
export function clearCite() {
  drop(CITE_HIGHLIGHT);
}
