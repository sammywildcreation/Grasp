/**
 * Give extracted page text back its shape.
 *
 * A PDF text layer arrives as lines with no semantics — a heading and a
 * sentence look identical. Rendering that as one pre-wrapped block is what
 * made the document read as a wall of text.
 *
 * Only what is genuinely recoverable is used: bullet markers, blank-line
 * paragraph breaks, and lines that look like headings. The bias is
 * deliberately towards paragraph: mislabelling a sentence as a heading is far
 * more jarring than missing a heading, so every rule here is conservative.
 */

export type Block =
  | { type: "heading"; text: string }
  | { type: "paragraph"; text: string }
  | { type: "bullets"; items: string[] }
  | { type: "rule" };

const BULLET = /^\s*(?:[•‣▪◦·–—*]|-(?!\w)|\d+[.)])\s+(.*)$/;

/**
 * Characters documents draw separators out of. A run of these was meant as a
 * divider by whoever wrote the source, so it is rendered as one rather than
 * printed literally — a line of forty equals signs is noise on screen and
 * carries none of the meaning it had in a plain-text original.
 */
const DECORATIVE = /^[=\-–—_~*•·‣▪◦+#.:|/\\^<>]+$/;

/**
 * True for a line that is only repeated decoration.
 *
 * Deliberately strict, because the same characters appear inside real text. It
 * needs at least three marks, no letters or digits at all, and at most two
 * distinct characters — so "=====" and "-=-=-=-" are separators while "C++",
 * "--" and a lone em dash are left alone.
 */
function isRule(line: string): boolean {
  const compact = line.replace(/\s+/g, "");
  if (compact.length < 3) return false;
  if (/[\p{L}\p{N}]/u.test(compact)) return false;
  if (!DECORATIVE.test(compact)) return false;
  return new Set(compact).size <= 2;
}
const ENDS_SENTENCE = /[.!?,;:]$/;
const NUMBERED_HEADING = /^\d+(?:\.\d+)*\s+\S/;

/**
 * A heading is short, does not end like a sentence, and starts a block.
 * "1.2 Outputs, outcomes and impact" counts; a short last line of a paragraph
 * does not, because it is not at the start of one.
 */
/** Headings are short phrases. Eleven words is a sentence. */
const MAX_HEADING_WORDS = 8;
const MAX_HEADING_CHARS = 60;

/**
 * A line at or near the page's wrap column is wrapped prose, whatever it looks
 * like. Below this fraction of the longest line, it is short on purpose.
 */
const WRAP_RATIO = 0.7;
const MIN_LINES_TO_JUDGE_WRAP = 4;

/**
 * Below this, the longest line is not a wrap column — it is just a page of
 * short lines, such as a list. Applying the ratio there rejected real headings
 * for being almost as long as the bullets under them.
 */
const MIN_WRAP_COLUMN = 45;

function looksLikeHeading(
  line: string,
  isBlockStart: boolean,
  nextLine: string | undefined,
  wrapWidth: number | null,
): boolean {
  if (!isBlockStart) return false;
  const text = line.trim();
  if (text.length === 0 || text.length > MAX_HEADING_CHARS) return false;
  if (!/[A-Za-z]/.test(text)) return false;
  if (BULLET.test(text)) return false;

  // A PDF wraps long sentences mid-thought and the first half looks exactly
  // like a heading: short-ish, no full stop. Two things give it away.

  // One: the next line continuing in lower case.
  const next = (nextLine ?? "").trim();
  if (next && /^[a-z]/.test(next)) return false;

  // Two: length. This is what the lower-case rule cannot see, because a wrap
  // can fall inside a proper noun — "...on Amazon Kindle Direct" / "Publishing
  // (KDP)..." continues with a capital and reads as a heading by every other
  // measure. A line filling the wrap column is not a heading, and a heading is
  // not eleven words long.
  const words = text.split(/\s+/).length;
  if (words < 2 || words > MAX_HEADING_WORDS) return false;
  const pageWraps = wrapWidth !== null && wrapWidth >= MIN_WRAP_COLUMN;
  if (pageWraps && text.length > wrapWidth * WRAP_RATIO) return false;

  if (NUMBERED_HEADING.test(text)) return true;
  if (ENDS_SENTENCE.test(text)) return false;
  return true;
}

/**
 * The column this page wraps at, approximated by its longest line. Null when
 * there are too few lines to tell a wrap column from a short document.
 */
function wrapWidthOf(lines: string[]): number | null {
  const lengths = lines.map((l) => l.trim().length).filter((n) => n > 0);
  if (lengths.length < MIN_LINES_TO_JUDGE_WRAP) return null;
  return Math.max(...lengths);
}

/**
 * `headings` is what the PDF extractor judged, from font size and weight: the 0-based line numbers of `raw` that are headings
 * (`source_pages.headings`, 2 Dec 2026). When it is an array it is the whole truth for this page: those lines are headings and no other
 * line is promoted by the rule below. When it is null or absent nobody judged this page (older rows, pasted text, Word and text parts,
 * a PDF whose fonts gave nothing to judge by) and the inference below runs exactly as it always did, so those sources are unchanged.
 */
export function parsePageText(raw: string, headings?: readonly number[] | null): Block[] {
  const blocks: Block[] = [];
  const lines = (raw ?? "").replace(/\r\n?/g, "\n").split("\n");
  const judged = Array.isArray(headings) ? new Set(headings) : null;
  const wrapWidth = wrapWidthOf(lines);

  let paragraph: string[] = [];
  let bullets: string[] = [];
  let atBlockStart = true;

  const flushParagraph = () => {
    if (paragraph.length) {
      blocks.push({ type: "paragraph", text: paragraph.join(" ").trim() });
      paragraph = [];
    }
  };
  const flushBullets = () => {
    if (bullets.length) {
      blocks.push({ type: "bullets", items: bullets });
      bullets = [];
    }
  };
  const flushAll = () => {
    flushParagraph();
    flushBullets();
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    const nextLine = lines[i + 1];

    if (line === "") {
      flushAll();
      atBlockStart = true;
      continue;
    }

    // Checked before everything else: a separator is not a bullet, a heading
    // or a sentence, and it must not be allowed to look like one.
    if (isRule(line)) {
      flushAll();
      blocks.push({ type: "rule" });
      atBlockStart = true;
      continue;
    }

    // The extractor's judgement comes before everything but a blank line and a rule: "1. CONTENT" in a bold larger face is a heading, not item 1.
    if (judged?.has(i)) {
      flushAll();
      blocks.push({ type: "heading", text: line });
      atBlockStart = true;
      continue;
    }

    const bullet = line.match(BULLET);
    if (bullet) {
      flushParagraph();
      bullets.push(bullet[1].trim());
      atBlockStart = false;
      continue;
    }

    flushBullets();

    if (!judged && looksLikeHeading(line, atBlockStart, nextLine, wrapWidth)) {
      flushParagraph();
      blocks.push({ type: "heading", text: line });
      // Not a block start: two short lines in a row are far more often a
      // wrapped sentence than two consecutive headings.
      atBlockStart = false;
      continue;
    }

    paragraph.push(line);
    atBlockStart = false;
  }

  flushAll();
  return tidyRules(blocks);
}

/**
 * Collapse runs of separators into one, and drop the ones at either end.
 *
 * Documents fence their pages with them, so a page often opens and closes with
 * a rule that divides nothing. Two in a row divide nothing either.
 */
function tidyRules(blocks: Block[]): Block[] {
  const collapsed: Block[] = [];
  for (const block of blocks) {
    const previous = collapsed[collapsed.length - 1];
    if (block.type === "rule" && previous?.type === "rule") continue;
    collapsed.push(block);
  }
  while (collapsed[0]?.type === "rule") collapsed.shift();
  while (collapsed[collapsed.length - 1]?.type === "rule") collapsed.pop();
  return collapsed;
}

/**
 * `source_pages.headings` is jsonb, so it arrives as `unknown`. null (or anything that is not a list of non-negative whole numbers)
 * means "nobody judged this page", which is the safe reading: the old inference runs. An empty list is a real answer: judged, none.
 */
export function parseHeadings(value: unknown): number[] | null {
  if (!Array.isArray(value)) return null;
  const out: number[] = [];
  for (const v of value) {
    if (typeof v !== "number" || !Number.isInteger(v) || v < 0) return null;
    out.push(v);
  }
  return out;
}
