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
  | { type: "bullets"; items: string[] };

const BULLET = /^\s*(?:[•‣▪◦·–—*]|-(?!\w)|\d+[.)])\s+(.*)$/;
const ENDS_SENTENCE = /[.!?,;:]$/;
const NUMBERED_HEADING = /^\d+(?:\.\d+)*\s+\S/;

/**
 * A heading is short, does not end like a sentence, and starts a block.
 * "1.2 Outputs, outcomes and impact" counts; a short last line of a paragraph
 * does not, because it is not at the start of one.
 */
function looksLikeHeading(
  line: string,
  isBlockStart: boolean,
  nextLine: string | undefined,
): boolean {
  if (!isBlockStart) return false;
  const text = line.trim();
  if (text.length === 0 || text.length > 70) return false;
  if (!/[A-Za-z]/.test(text)) return false;
  if (BULLET.test(text)) return false;

  // The decisive signal. A PDF wraps long sentences mid-thought, and the first
  // half looks exactly like a heading: short, no full stop. What gives it away
  // is the next line continuing in lower case. Without this check every
  // wrapped sentence in the document becomes a heading.
  const next = (nextLine ?? "").trim();
  if (next && /^[a-z]/.test(next)) return false;

  if (NUMBERED_HEADING.test(text)) return true;
  if (ENDS_SENTENCE.test(text)) return false;

  // More than one word, so stray page furniture like a folio number stays
  // body text.
  return text.split(/\s+/).length > 1;
}

export function parsePageText(raw: string): Block[] {
  const blocks: Block[] = [];
  const lines = (raw ?? "").replace(/\r\n?/g, "\n").split("\n");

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

    const bullet = line.match(BULLET);
    if (bullet) {
      flushParagraph();
      bullets.push(bullet[1].trim());
      atBlockStart = false;
      continue;
    }

    flushBullets();

    if (looksLikeHeading(line, atBlockStart, nextLine)) {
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
  return blocks;
}
