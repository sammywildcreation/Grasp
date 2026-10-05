/**
 * Evidence and answer-in-text checks, shared by every generator that asks the
 * model to quote the document (the quiz, and the flashcards).
 *
 * Everything here is pure. Lifted verbatim out of quiz.ts so a second caller
 * proves the boundary: nothing in this file knows what a question, a card or a
 * slot is. What a rejection is called, and which checks run in which order,
 * stays with each generator.
 */

/* ---------------------------------------------------------------- evidence */

/** Evidence is a sentence, not a paragraph and not a fragment. */
export const EVIDENCE_MIN = 25;
export const EVIDENCE_MAX = 300;

/**
 * The exception to EVIDENCE_MIN: a quote that is a WHOLE LINE of the cited chunk
 * may be shorter, down to this. The floor exists so a short quote ("the") cannot
 * match anywhere and prove nothing; a whole line starts at a line start and ends
 * at a line end, so it cannot match by accident. It was needed because a document
 * of one-line facts ("226 screens in total", 20 characters) lost a real question
 * to the floor. See CLAUDE.md, "First confirmed false rejection".
 */
export const EVIDENCE_MIN_WHOLE_LINE = 8;
// (Applies to both ways of qualifying: a whole line, or a whole sentence.)

/**
 * Is this quote exactly one line of the chunk, and a line that stands alone?
 * Compared after the same typography folding the match uses, never by case or
 * fuzzily. A quote that is part of a line, or spans two, is not a whole line,
 * and neither is a line whose NEXT line begins in lower case (a typographic wrap).
 *
 * What it does NOT know is whether the line is a unit of meaning: in a prose PDF
 * a line is where the text layer happened to wrap. That risk was measured, and
 * only ever admits quotes under EVIDENCE_MIN that begin and end on a line edge.
 */
export function isWholeLine(quote: string, chunkText: string): boolean {
  const q = fold(quote);
  if (!q) return false;
  const lines = chunkText.split(/\r?\n/);
  // A line that the next one carries on in lower case is a wrap, not a
  // statement: "nobody to ask, and no way to check" / "they've understood it".
  // Measured as rare, and exactly the risky case, so it is refused outright.
  return lines.some((line, i) => fold(line) === q && !/^\s*\p{Ll}/u.test(lines[i + 1] ?? ""));
}

/** A sentence ends in terminal punctuation, optionally closed by a quote or bracket. */
const SENTENCE_END = /[.!?]["')\]]*$/;
const SENTENCE_START = /^["'(\[]*[\p{Lu}\p{N}]/u;
/**
 * What may sit just before a sentence boundary without it being one. A full stop
 * after an abbreviation or an initial does not end a sentence, and treating it as
 * one would present the tail of a sentence ("Smith went home.") as a whole.
 * Deliberately a list and not "any short word": "He did it." ends a sentence.
 */
const NOT_A_SENTENCE_END =
  /(?:^|\s)(?:Mr|Mrs|Ms|Dr|Prof|St|Sr|Jr|vs|etc|e\.g|i\.e|No|Nos|Fig|Figs|Inc|Ltd|Co|approx|est|[\p{Lu}])\.["')\]]*\s+$/u;

/**
 * Is this quote exactly one SENTENCE of the chunk? Bounded on both sides — it
 * starts at the chunk's start or just after a sentence end, and ends in terminal
 * punctuation followed by whitespace or the chunk's end — and it stands on one
 * line.
 *
 * It exists because the chunker welds a newline after a sentence end into a space
 * (CLAUDE.md, "The whole-line test cannot see..."), so a short sentence such as
 * "No code yet." is not a line of the chunk and isWholeLine cannot see it. A
 * sentence is a unit of meaning where a wrapped line is not, which is why this
 * needs no wrap guard. What it refuses, and why:
 *  - a quote with a line break inside it: that is a heading welded to a sentence,
 *    or a sentence the page wrapped, and the line way is the one for lines;
 *  - one that begins after an abbreviation or initial, which only looks like a
 *    boundary;
 *  - one the following text carries on from in lower case.
 * Typography is folded, case and whitespace are not.
 */
export function isWholeSentence(quote: string, chunkText: string): boolean {
  const q = foldTypography(quote).trim();
  if (!q || /\r|\n/.test(q)) return false;
  if (!SENTENCE_END.test(q) || !SENTENCE_START.test(q)) return false;
  const text = foldTypography(chunkText);
  for (let at = text.indexOf(q); at !== -1; at = text.indexOf(q, at + 1)) {
    const before = text.slice(0, at);
    const after = text.slice(at + q.length);
    const startsAtBoundary =
      before === "" || (/[.!?]["')\]]*\s+$/.test(before) && !NOT_A_SENTENCE_END.test(before));
    const endsAtBoundary = after === "" || /^\s/.test(after);
    const carriesOn = /^\s*\p{Ll}/u.test(after);
    if (startsAtBoundary && endsAtBoundary && !carriesOn) return true;
  }
  return false;
}

/**
 * The one exception to EVIDENCE_MIN, with two ways to qualify. Neither contains
 * the other: "226 screens in total" is a whole line with no terminal punctuation
 * (so not a sentence), and "No code yet." is a whole sentence the chunker has
 * welded into a longer line (so not a line).
 */
export function isStandalone(quote: string, chunkText: string): boolean {
  return isWholeLine(quote, chunkText) || isWholeSentence(quote, chunkText);
}

/** Which normalisation let a match through, recorded on the question. */
export type EvidenceMatch = "exact" | "whitespace" | "typography";

const collapse = (s: string) => s.replace(/\s+/g, " ").trim();

/**
 * Fold typographic variants to plain ones. A PDF text layer and a model both
 * drift between curly and straight quotes, en and em dashes and the ellipsis
 * character without either being wrong.
 */
function foldTypography(s: string): string {
  return s
    .replace(/­/g, "")
    .replace(/[‘’‚‛′]/g, "'")
    .replace(/[“”„‟″]/g, '"')
    .replace(/[‐‑‒–—―−]/g, "-")
    .replace(/…/g, "...");
}

function fold(s: string): string {
  return collapse(foldTypography(s));
}

/**
 * Is this sentence really in this chunk? Tried from strictest to loosest, and
 * the first step that matches is returned so it can be recorded.
 *
 * Deliberately no case folding and no fuzzy matching: a sentence that is
 * almost in the chunk is a sentence the model wrote, and the page chip would
 * be vouching for words the document does not contain.
 *
 * What a match proves: the chunk contains the sentence. It does not prove the
 * question is supported by it — that is still the model's claim.
 */
export function matchEvidence(evidence: string, chunkText: string): EvidenceMatch | null {
  const e = evidence.trim();
  if (e && chunkText.includes(e)) return "exact";
  if (e && collapse(chunkText).includes(collapse(e))) return "whitespace";
  if (e && fold(chunkText).includes(fold(e))) return "typography";
  return null;
}

/* ------------------------------------------------------- answer in the text */

/*
 * The prompt tells the model the answer must be written in the cited chunk. A
 * prompt is a request, and this project does not trust requests where it can
 * check. What can be checked mechanically is narrow — numbers and a few
 * unmistakable phrasings — and it is the failure that was seen: a "hard"
 * question whose answer, 240, appeared nowhere in the document, under a page
 * chip claiming page 11. These two checks catch that class. They do NOT prove a
 * question is supported by its chunk (a derived answer with no number, or a
 * wrong name, passes them); that remains the model's claim, and the prompt and
 * the reader's own check on the page are what stand behind it.
 */

/** Phrasings that announce a case the text does not discuss. High precision on purpose. */
const HYPOTHETICAL: { label: string; re: RegExp }[] = [
  { label: "suppose / imagine / hypothetical", re: /\b(suppose|imagine|hypothetical(?:ly)?)\b/i },
  { label: "what if", re: /\bwhat if\b/i },
  { label: "if … instead", re: /\bif\b[^?.!]{0,120}\binstead\b/i },
];

/**
 * Which of the phrasings matched, or null. The LABEL is what gets logged, never
 * the stem: a rejection has to be diagnosable without the question's words
 * reaching a log.
 */
export function hypotheticalMarker(stem: string): string | null {
  return HYPOTHETICAL.find((h) => h.re.test(stem))?.label ?? null;
}

export function isHypothetical(stem: string): boolean {
  return hypotheticalMarker(stem) !== null;
}

const NUMBER_WORDS: Record<string, string> = {
  zero: "0", one: "1", two: "2", three: "3", four: "4", five: "5", six: "6",
  seven: "7", eight: "8", nine: "9", ten: "10",
  first: "1", second: "2", third: "3", fourth: "4", fifth: "5", sixth: "6",
  seventh: "7", eighth: "8", ninth: "9", tenth: "10",
};

/** Digit runs, with thousands separators removed: "1,200" is 1200. */
function digitsIn(text: string): string[] {
  return (text.match(/\d[\d,]*(?:\.\d+)?/g) ?? []).map((n) => n.replace(/,/g, "").replace(/\.$/, ""));
}

/**
 * Every number the chunk gives, as digits: the ones written as digits and the
 * small ones written as words, so "three" in the text supports "3" in a
 * question. Permissive on purpose in that direction — a false rejection costs a
 * slot and makes the quiz partial, and "one" in "no one" can only let a "1"
 * through, never block a legitimate answer.
 */
function numbersGiven(chunkText: string): Set<string> {
  const given = new Set(digitsIn(chunkText));
  for (const word of chunkText.toLowerCase().match(/[a-z]+/g) ?? []) {
    if (word in NUMBER_WORDS) given.add(NUMBER_WORDS[word]);
  }
  return given;
}

/** How many distinct numbers the chunk gives. Logged beside a rejection so "the chunk has none" is distinguishable from "the chunk has them in a form this did not read". */
export function numbersGivenCount(chunkText: string): number {
  return numbersGiven(chunkText).size;
}

/**
 * The numbers in `texts` that the chunk does not give. A question whose stem or
 * correct answer carries a number the chunk never states is working with an
 * invented premise or a worked-out result, and the page it cites cannot vouch
 * for it.
 */
export function numbersNotInText(texts: string[], chunkText: string): string[] {
  const given = numbersGiven(chunkText);
  const missing = new Set<string>();
  for (const t of texts) for (const n of digitsIn(t)) if (!given.has(n)) missing.add(n);
  return [...missing];
}


/**
 * One quoted sentence and the step that matched it. `text` is stored EXACTLY as
 * it matched — line breaks and all — because the stored string is what proves the
 * match; collapsing whitespace is a display concern, not a storage one.
 */
export type EvidenceItem = { text: string; match: EvidenceMatch };

/** One to three sentences. A hard answer is assembled from several statements. */
export const EVIDENCE_MAX_SENTENCES = 3;
