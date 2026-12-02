/**
 * Position-aware reading of a PDF's text (2 Dec 2026, Sam's rulings A, B and C).
 *
 * `unpdf.extractText` joins every item with a newline at each line end and nothing else: no blank line where the page shows a paragraph
 * gap, no sign that a line was a heading, and the printed page number comes out as a line of text. pdf.js knows all of that (each item
 * carries its position, height and font), so this module reads it once, here, and records the judgement:
 *
 *   A  PARAGRAPH BREAKS  a blank line where the gap to the line above is more than 1.5x the page's own line pitch.
 *   B  HEADINGS          which lines are headings, from font size and weight, stored as line numbers (`source_pages.headings`).
 *   C  PAGE FURNITURE    a line that is only a number, in the top or bottom margin, equal to its own page number plus a constant
 *                        offset that holds on at least three pages. The ONLY rule that removes words, so it is counted and logged.
 *
 * What this never does: reorder, add, or change a word. Reading order is pdf.js's. The only text ever removed is a number that is the page's
 * own number. A heading that spans two lines is joined with a space (the words are the same). Everything uncertain degrades to what the old
 * extractor produced: no break, no heading, nothing dropped. Pure and dependency-free, so it is tested without a PDF.
 */

export type LayoutItem = {
  str: string;
  /** Baseline, PDF units, origin bottom-left (pdf.js `transform[5]`). */
  y: number;
  /** Font height (pdf.js `height`). */
  height: number;
  hasEOL: boolean;
  /** True when the item's font is a bold face. Null/false when unknown, which only means "not judged by weight". */
  bold: boolean;
};

export type LayoutPage = {
  items: LayoutItem[];
  /** pdf.js `view`: [x0, y0, x1, y1]. */
  view: [number, number, number, number];
};

export type LaidOutPage = {
  text: string;
  /** 0-based line numbers of `text.split("\n")` that are headings; null when the document gave nothing to judge by. */
  headings: number[] | null;
};

export type LayoutReport = {
  /** Lines removed as page furniture. */
  furnitureDropped: number;
  /** The constant that was found (page number = page index + offset), or null. */
  furnitureOffset: number | null;
  /** Blank lines added between paragraphs. */
  breaksAdded: number;
  headingsFound: number;
  headingPages: number;
  /** Why headings were not judged, or null when they were. */
  headingsNotJudged: string | null;
  /** Heading-shaped lines left as plain text because they repeat on many pages (running headers). */
  runningHeadersLeft: number;
  bodyHeight: number | null;
};

// ---- tunables: every number is named and justified, none is tuned against a document ----

/** A gap larger than this many line pitches is a paragraph break. 1.5 is "half a line more than the line spacing": typical paragraph spacing is 1.3 to 2 lines. */
export const BREAK_RATIO = 1.5;
/** Top and bottom fraction of the page where a lone page number may sit. */
export const MARGIN_BAND = 0.08;
/** A constant page-number offset must be seen on at least this many pages before anything is dropped. */
export const FURNITURE_MIN_PAGES = 3;
/** A line this many times the body height is a heading by size. */
export const HEADING_SIZE_RATIO = 1.2;
/** A bold line at (about) body size needs this fraction of body size to count: smaller bold text is a footnote or a caption. */
export const BOLD_MIN_RATIO = 0.95;
export const HEADING_MAX_WORDS = 12;
export const HEADING_MAX_CHARS = 100;
/** After joining a wrapped heading. */
export const HEADING_JOINED_MAX_WORDS = 14;
export const HEADING_JOINED_MAX_CHARS = 120;
/** If more than this fraction of a document's lines look like headings, the fonts are not telling us anything: judge none. */
export const HEADING_DENSITY_MAX = 0.25;
/** Heading-shaped text that appears on at least this many pages AND this fraction of pages is a running header, not a heading. */
export const RUNNING_HEADER_MIN_PAGES = 3;
export const RUNNING_HEADER_FRACTION = 0.3;

type Line = {
  text: string;
  y: number;
  height: number;
  bold: boolean;
  /** Set when this line is page furniture. */
  furniture?: boolean;
};

const TERMINAL = /[.!?,;]$/;

const median = (xs: number[]): number | null => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/** The same lines the old extractor produced: items joined, a newline where pdf.js says a line ended. */
export function linesOf(items: LayoutItem[]): Line[] {
  const lines: Line[] = [];
  let buf = "";
  let y: number | null = null;
  let height = 0;
  let boldChars = 0;
  let chars = 0;
  const close = () => {
    const text = buf.replace(/\s+/g, " ").trim();
    if (text) lines.push({ text, y: y ?? 0, height, bold: chars > 0 && boldChars / chars >= 0.6 });
    buf = "";
    y = null;
    height = 0;
    boldChars = 0;
    chars = 0;
  };
  for (const it of items) {
    if (it.str.trim()) {
      if (y === null) y = it.y;
      height = Math.max(height, it.height);
      const n = it.str.trim().length;
      chars += n;
      if (it.bold) boldChars += n;
    }
    buf += it.str;
    if (it.hasEOL) close();
  }
  close();
  return lines;
}

/** Character-weighted median of line heights over the whole document: the size of the body text. */
function bodyHeightOf(pages: Line[][]): number | null {
  const pairs: { h: number; w: number }[] = [];
  for (const lines of pages) for (const l of lines) if (l.height > 0) pairs.push({ h: l.height, w: l.text.length });
  if (!pairs.length) return null;
  pairs.sort((a, b) => a.h - b.h);
  const total = pairs.reduce((n, p) => n + p.w, 0);
  let run = 0;
  for (const p of pairs) {
    run += p.w;
    if (run >= total / 2) return p.h;
  }
  return pairs[pairs.length - 1].h;
}

/** Consecutive baseline gaps between similar-sized lines that are plainly neighbours (not a jump to another column). */
function gapsOf(lines: Line[]): number[] {
  const gaps: number[] = [];
  for (let i = 1; i < lines.length; i++) {
    const g = lines[i - 1].y - lines[i].y;
    const h = Math.max(lines[i].height, lines[i - 1].height);
    if (g > 0 && g < 3 * h && Math.abs(lines[i].height - lines[i - 1].height) < 1) gaps.push(g);
  }
  return gaps;
}

/** Rule C: which (page index, line index) are furniture. */
function findFurniture(pages: LayoutPage[], lineSets: Line[][]): { offset: number | null; marks: Map<number, number> } {
  const votes = new Map<number, number>();
  const cands: { page: number; line: number; offset: number }[] = [];
  pages.forEach((p, pi) => {
    const [, y0, , y1] = p.view;
    const band = (y1 - y0) * MARGIN_BAND;
    lineSets[pi].forEach((l, li) => {
      if (!/^\d{1,4}$/.test(l.text)) return;
      if (!(l.y < y0 + band || l.y > y1 - band)) return;
      const offset = Number(l.text) - (pi + 1);
      cands.push({ page: pi, line: li, offset });
      votes.set(offset, (votes.get(offset) ?? 0) + 1);
    });
  });
  let best: number | null = null;
  let bestVotes = 0;
  for (const [o, v] of votes) if (v > bestVotes) { best = o; bestVotes = v; }
  const marks = new Map<number, number>();
  if (best === null || bestVotes < FURNITURE_MIN_PAGES) return { offset: null, marks };
  // `marks` is keyed by page, so at most one line per page is ever dropped (the last one carrying the offset).
  for (const c of cands) if (c.offset === best) marks.set(c.page, c.line);
  return { offset: best, marks };
}

const wordsOf = (t: string) => t.split(/\s+/).filter(Boolean).length;

export function layoutPages(pages: LayoutPage[]): { pages: LaidOutPage[]; report: LayoutReport } {
  const lineSets = pages.map((p) => linesOf(p.items));

  // ---- Rule C first: a page number must not take part in gaps or heading judgement.
  const furn = findFurniture(pages, lineSets);
  let furnitureDropped = 0;
  const kept: Line[][] = lineSets.map((lines, pi) => {
    const at = furn.marks.get(pi);
    if (at === undefined) return lines;
    furnitureDropped++;
    return lines.filter((_, li) => li !== at);
  });

  const body = bodyHeightOf(kept);
  const docGaps = kept.flatMap(gapsOf);
  const docPitch = median(docGaps);

  // ---- Rule B: candidates, page by page.
  type Cand = { page: number; line: number; bySize: boolean };
  const cands: Cand[] = [];
  const pitchOf = (pi: number): number | null => {
    const g = gapsOf(kept[pi]);
    return g.length >= 3 ? median(g) : docPitch;
  };
  kept.forEach((lines, pi) => {
    const pitch = pitchOf(pi);
    lines.forEach((l, li) => {
      if (body === null) return;
      if (!/\p{L}/u.test(l.text)) return; // a line with no letter (including a bare number) is never a heading
      if (wordsOf(l.text) > HEADING_MAX_WORDS || l.text.length > HEADING_MAX_CHARS) return;
      if (TERMINAL.test(l.text)) return;
      const bySize = l.height >= body * HEADING_SIZE_RATIO;
      if (bySize) { cands.push({ page: pi, line: li, bySize: true }); return; }
      // Bold at body size: only when it stands alone, or a bold label inside a paragraph would be taken for a heading.
      if (l.bold && l.height >= body * BOLD_MIN_RATIO && pitch !== null) {
        const before = li === 0 ? Infinity : lines[li - 1].y - l.y;
        const after = li === lines.length - 1 ? Infinity : l.y - lines[li + 1].y;
        if (before >= BREAK_RATIO * pitch && after >= 1.2 * pitch) cands.push({ page: pi, line: li, bySize: false });
      }
    });
  });

  // Join a heading that wrapped: consecutive candidates, same size, tight spacing.
  type Head = { page: number; first: number; last: number; text: string };
  const heads: Head[] = [];
  for (const c of cands) {
    const l = kept[c.page][c.line];
    const prev = heads[heads.length - 1];
    const prevLine = prev ? kept[prev.page][prev.last] : null;
    if (prev && prevLine && prev.page === c.page && prev.last === c.line - 1 && Math.abs(prevLine.height - l.height) < 0.5 && prevLine.y - l.y < 1.6 * l.height) {
      prev.last = c.line;
      prev.text = `${prev.text} ${l.text}`;
    } else heads.push({ page: c.page, first: c.line, last: c.line, text: l.text });
  }
  const joinedOk = (h: Head) => h.first === h.last || (wordsOf(h.text) <= HEADING_JOINED_MAX_WORDS && h.text.length <= HEADING_JOINED_MAX_CHARS && !TERMINAL.test(h.text));
  let accepted = heads.filter(joinedOk);

  // Running headers: the same heading-shaped text on many pages is the document's header, not its sections.
  const pageCount = pages.length;
  const byText = new Map<string, Set<number>>();
  for (const h of accepted) {
    const k = h.text.toLowerCase();
    if (!byText.has(k)) byText.set(k, new Set());
    byText.get(k)!.add(h.page);
  }
  let runningHeadersLeft = 0;
  accepted = accepted.filter((h) => {
    const n = byText.get(h.text.toLowerCase())!.size;
    const running = n >= RUNNING_HEADER_MIN_PAGES && n >= RUNNING_HEADER_FRACTION * pageCount;
    if (running) runningHeadersLeft++;
    return !running;
  });

  const totalLines = kept.reduce((n, l) => n + l.length, 0);
  let notJudged: string | null = null;
  if (body === null) notJudged = "no text to measure";
  else if (accepted.length === 0) notJudged = "no line stood out by size or weight";
  else if (accepted.length > HEADING_DENSITY_MAX * totalLines) notJudged = `${accepted.length} of ${totalLines} lines looked like headings, so the fonts say nothing`;
  if (notJudged) accepted = [];

  // ---- Assemble: lines, blank lines for breaks (A) and around headings (B).
  let breaksAdded = 0;
  const headIdx = new Map<string, Head>(); // `${page}:${firstLine}` -> head
  for (const h of accepted) headIdx.set(`${h.page}:${h.first}`, h);
  const skip = new Set<string>();
  for (const h of accepted) for (let k = h.first + 1; k <= h.last; k++) skip.add(`${h.page}:${k}`);

  const out: LaidOutPage[] = kept.map((lines, pi) => {
    const pitch = pitchOf(pi);
    const outLines: string[] = [];
    const headLines: number[] = [];
    let prev: Line | null = null;
    let prevWasHeading = false;
    lines.forEach((l, li) => {
      if (skip.has(`${pi}:${li}`)) return;
      const head = headIdx.get(`${pi}:${li}`);
      const gap = prev ? prev.y - l.y : 0;
      const gapBreak = prev !== null && pitch !== null && gap > BREAK_RATIO * pitch;
      const needBlank = outLines.length > 0 && (gapBreak || !!head || prevWasHeading);
      if (needBlank && outLines[outLines.length - 1] !== "") {
        outLines.push("");
        breaksAdded++;
      }
      if (head) headLines.push(outLines.length);
      outLines.push(head ? head.text : l.text);
      prev = lines[head ? head.last : li];
      prevWasHeading = !!head;
    });
    return { text: outLines.join("\n"), headings: notJudged ? null : headLines };
  });

  return {
    pages: out,
    report: {
      furnitureDropped,
      furnitureOffset: furn.offset,
      breaksAdded,
      headingsFound: accepted.length,
      headingPages: new Set(accepted.map((h) => h.page)).size,
      headingsNotJudged: notJudged,
      runningHeadersLeft,
      bodyHeight: body,
    },
  };
}

/** One readable line for the function's log: what the layout pass did, as counts only (never text). */
export function describeLayout(r: LayoutReport): string {
  const furniture = r.furnitureOffset === null ? "page numbers: none found" : `page numbers: ${r.furnitureDropped} lines dropped (page number = page ${r.furnitureOffset >= 0 ? "+" : "-"} ${Math.abs(r.furnitureOffset)})`;
  const heads = r.headingsNotJudged ? `headings: not judged (${r.headingsNotJudged})` : `headings: ${r.headingsFound} on ${r.headingPages} pages`;
  const running = r.runningHeadersLeft ? `, ${r.runningHeadersLeft} running headers left as text` : "";
  return `${furniture}; ${heads}${running}; ${r.breaksAdded} blank lines added`;
}

/**
 * The layout pass as the extractor uses it, with the one promise that matters: it must never cost the document. `plain` is the text exactly as the old extractor wrote it;
 * if reading or laying out throws, or the page counts disagree, that text goes in unchanged with no headings judged, and the note says so (the caller logs it).
 */
export async function applyLayout(
  plain: string[],
  read: () => Promise<{ pages: LayoutPage[]; weightlessPages: number }>,
  layout: typeof layoutPages = layoutPages,
  log: (line: string) => void = (l) => console.error(`extract-document: ${l}`),
): Promise<{ texts: string[]; headings: (number[] | null)[]; note: string; failed: boolean }> {
  const fallback = (note: string) => {
    log(note); // a failed layout is always said in the log: the document still goes in, so this is the only trace
    return { texts: plain, headings: plain.map(() => null), note, failed: true };
  };
  try {
    const got = await read();
    const laid = layout(got.pages);
    if (laid.pages.length !== plain.length) return fallback(`layout: SKIPPED (page counts disagree: ${laid.pages.length} against ${plain.length}), plain text used`);
    return {
      texts: laid.pages.map((p) => p.text.trim()),
      headings: laid.pages.map((p) => p.headings),
      note: `layout: ${describeLayout(laid.report)}${got.weightlessPages ? `; ${got.weightlessPages} pages read by size only` : ""}`,
      failed: false,
    };
  } catch (e) {
    return fallback(`layout: FAILED (${e instanceof Error ? `${e.name}: ${e.message}` : String(e)}), plain text used`);
  }
}
