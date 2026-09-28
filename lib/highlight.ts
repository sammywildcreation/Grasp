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

/** The name the app's find highlights are registered under. */
export const FIND_HIGHLIGHT = "grasp-find";
export const FIND_CURRENT_HIGHLIGHT = "grasp-find-current";

/** True when this browser can paint a range without touching the DOM. */
export function canHighlight(): boolean {
  return (
    typeof CSS !== "undefined" &&
    "highlights" in CSS &&
    typeof Highlight !== "undefined"
  );
}

/** Every text node under an element, with the concatenated text they form. */
export function collectText(container: Element): {
  text: string;
  nodes: Text[];
  lengths: number[];
} {
  const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
  const nodes: Text[] = [];
  const lengths: number[] = [];
  let text = "";

  let node = walker.nextNode() as Text | null;
  while (node) {
    nodes.push(node);
    lengths.push(node.data.length);
    text += node.data;
    node = walker.nextNode() as Text | null;
  }

  return { text, nodes, lengths };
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
 * Every place `needle` appears in an element's rendered text, as Ranges.
 *
 * Used by search now and by read-aloud later, which is why it takes a needle
 * rather than a match: the caller knows what it is looking for, not where it
 * ended up on screen.
 */
export function rangesFor(container: Element, needle: string): Range[] {
  if (!needle.trim()) return [];
  const { text, nodes, lengths } = collectText(container);
  const pattern = renderedPattern(needle);
  const ranges: Range[] = [];

  for (const match of text.matchAll(pattern)) {
    if (match.index === undefined || match[0].length === 0) continue;
    const range = rangeFor(nodes, lengths, match.index, match.index + match[0].length);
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
  if (ranges.length === 0) registry.delete(name);
  else registry.set(name, new Highlight(...ranges));
  return true;
}

/** Take every highlight this module owns back off the page. */
export function clearHighlights() {
  if (!canHighlight()) return;
  const registry = (CSS as unknown as { highlights: Map<string, unknown> })
    .highlights;
  registry.delete(FIND_HIGHLIGHT);
  registry.delete(FIND_CURRENT_HIGHLIGHT);
}
