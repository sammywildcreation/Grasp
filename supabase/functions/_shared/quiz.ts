/**
 * The quiz, without the model or the database.
 *
 * Everything here is pure, so the parts that decide whether a quiz is honest —
 * how the document is divided, what counts as a valid question, whether the
 * evidence is really in the chunk — can be tested without a network.
 *
 * The rule from the summary carries over whole: **a quiz drawn only from the
 * first pages of a long document looks exactly like a good quiz.** So coverage
 * is not left to the model. The document is cut into as many equal slices as
 * there are questions, one question is owed from each slice, and a slice that
 * produced no valid question is a counted loss that makes the quiz `partial`.
 */
import type { Chunk } from "./citations.ts";
import { EMPTY_PAGE_MAX_CHARS, renderChunks } from "./citations.ts";

export type QuizKind = "multiple_choice" | "true_false";
export type Level = "easy" | "medium" | "hard";
export type QuestionType = QuizKind | "mixed";
export type Difficulty = Level | "mixed";

/** The counts the form offers. */
export const COUNTS = [5, 10, 15, 20] as const;

/**
 * One question owed, and everything fixed about it before the model is asked.
 * `kind` and `level` are assigned HERE and recorded from here; whatever the
 * model says about either is ignored.
 */
export type Slot = {
  /** 1-based, and the question's position in the quiz. */
  slot: number;
  chunkIds: string[];
  kind: QuizKind;
  level: Level;
};

/* ------------------------------------------------------------ seeded random */

/**
 * Deterministic, because a quiz is built across several invocations and every
 * one must rebuild the identical slots and the identical option order. The
 * seed is the quiz run's id.
 */
export function seedFrom(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed: number): () => number {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffled<T>(items: T[], seed: string): T[] {
  const out = [...items];
  const random = mulberry32(seedFrom(seed));
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/* ------------------------------------------------------------------- slots */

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
 * How many questions a scope can support: the chunks long enough to carry one.
 * Capacity is what the reader is shown before they spend anything, so it means
 * "questions this document can actually support", not "chunks that exist".
 *
 * Known without a model call, so a request for more is answered up front:
 * "this document is shorter than that" is a fact about the document and not a
 * failure, and discovering it after generating is the worst place to find out.
 *
 * It is still an upper bound — a long chunk can hold nothing worth asking about
 * — and a model declining a slot on a legitimate chunk is a real shortfall that
 * reports `partial`. This fix removes the case where the shortfall was knowable;
 * it does not hide the case where it was not.
 */
export function quizCapacity(chunks: Chunk[]): number {
  return askableChunks(chunks).length;
}

/** Equal parts of three levels; the remainder goes medium, easy, hard. */
function balancedLevels(n: number): Level[] {
  const each = Math.floor(n / 3);
  const extra: Level[] = ["medium", "easy", "hard"];
  const rem = n - each * 3;
  const out: Level[] = [];
  for (const level of ["easy", "medium", "hard"] as Level[]) {
    out.push(...Array<Level>(each + (extra.indexOf(level) < rem ? 1 : 0)).fill(level));
  }
  return out;
}

/**
 * Cut the chunk list into equal contiguous slices, one per question, and
 * assign each its kind and level.
 *
 * "Mixed" is 2 multiple choice to 1 true/false: true/false is guessable at 50%,
 * so it earns the smaller share. Kind and level are shuffled from different
 * seeds so they are independent — otherwise every true/false would be hard.
 *
 * Slices are cut over the ASKABLE chunks only (see `askableChunks`), and never
 * more of them than there are such chunks: a slice with no text, or only a stub,
 * cannot be asked about. The filter is here and not left to callers, so none can
 * forget it and capacity can never promise a slot this function will not cut.
 */
export function allocateSlots(
  allChunks: Chunk[],
  count: number,
  type: QuestionType,
  difficulty: Difficulty,
  seed: string,
): Slot[] {
  const chunks = askableChunks(allChunks);
  const n = Math.min(count, chunks.length);
  if (n <= 0) return [];

  let kinds: QuizKind[];
  if (type === "mixed") {
    const mc = Math.round((n * 2) / 3);
    kinds = shuffled(
      [
        ...Array<QuizKind>(mc).fill("multiple_choice"),
        ...Array<QuizKind>(n - mc).fill("true_false"),
      ],
      `${seed}:kind`,
    );
  } else {
    kinds = Array<QuizKind>(n).fill(type);
  }

  const levels: Level[] =
    difficulty === "mixed"
      ? shuffled(balancedLevels(n), `${seed}:level`)
      : Array<Level>(n).fill(difficulty);

  const base = Math.floor(chunks.length / n);
  const rem = chunks.length % n;
  const slots: Slot[] = [];
  let at = 0;
  for (let i = 0; i < n; i++) {
    const size = base + (i < rem ? 1 : 0);
    slots.push({
      slot: i + 1,
      chunkIds: chunks.slice(at, at + size).map((c) => c.id),
      kind: kinds[i],
      level: levels[i],
    });
    at += size;
  }
  return slots;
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
export function slotsThatFit(
  slots: Slot[],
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
export function groupSlots(
  slots: Slot[],
  maxChunks: number,
  maxSlots = Number.POSITIVE_INFINITY,
): Slot[][] {
  const groups: Slot[][] = [];
  for (let i = 0; i < slots.length; ) {
    const size = slotsThatFit(slots, i, maxChunks, maxSlots);
    groups.push(slots.slice(i, i + size));
    i += size;
  }
  return groups;
}

/* ----------------------------------------------------------------- prompts */

const KIND_LABEL: Record<QuizKind, string> = {
  multiple_choice: "multiple choice",
  true_false: "true/false",
};

export function slotHeading(slot: Slot): string {
  return `=== Slot ${slot.slot}: ${KIND_LABEL[slot.kind]}, ${slot.level} ===`;
}

/** The slots as the model sees them: a heading, then that slot's chunks only. */
export function renderSlots(slots: Slot[], chunkById: Map<string, Chunk>): string {
  return slots
    .map((s) => {
      const chunks = s.chunkIds.map((id) => chunkById.get(id)).filter(Boolean) as Chunk[];
      return `${slotHeading(s)}\n${renderChunks(chunks)}`;
    })
    .join("\n\n");
}

/**
 * The prompt for writing questions.
 *
 * `retry` is the second attempt at slots that came back unfilled. It names that
 * and restates the evidence rule, because an unfilled slot is mostly a failed
 * evidence check, and "try again" without saying why repeats the failure.
 */
export function questionsPrompt(retry: boolean, notes: string[] = []): string {
  return `You write quiz questions for someone studying alone from their own document.

You are given several slots. Each starts with a heading like
"=== Slot 3: multiple choice, medium ===" and is followed by the text its
question must be written from, as chunks. Each chunk starts with its id in
square brackets, like [c007].${
    retry
      ? `

An earlier pass wrote no valid question for these slots. The usual reason is
the evidence: it must be copied from the chunk exactly, word for word, and
nothing about it may be paraphrased, shortened with an ellipsis or wrapped in
quotation marks.${
          notes.length > 0
            ? `

Why each slot was rejected:
${notes.join("\n")}`
            : ""
        }`
      : ""
  }

Return JSON only, matching exactly:

{"questions": [{"slot": number, "question": <question> | null}]}

A multiple choice <question> is:
{"stem": string, "options": [string, string, string, string], "answer": 0 | 1 | 2 | 3, "explanation": string, "evidence": [string], "chunk_id": string}

A true/false <question> is:
{"stem": string, "answer": true | false, "explanation": string, "evidence": [string], "chunk_id": string}

Rules:
- Give EXACTLY ONE entry for EVERY slot listed, in order. Never skip a slot and
  never merge two slots into one entry.
- Write each question from its own slot's text only, of the kind and level its
  heading names. The kind in the heading is binding.
- "chunk_id" is the id of a chunk that appears under THAT slot's heading, and
  only such an id. Never invent one.
- "evidence" is ONE TO THREE sentences copied word for word from that chunk,
  which together show where the answer comes from. Give one when a single
  sentence states the answer. When the answer is put together from several
  statements, give EVERY statement it depends on, up to three: the reader is shown
  these and will take them to be the whole of the support. Each is checked
  against the chunk, so do not paraphrase, and do not add quotation marks or an
  ellipsis.
- Multiple choice: four options, exactly one correct. The three wrong ones are
  plausible to someone who skimmed the text. Never "all of the above" or "none
  of the above".
- True/false: the stem is a single statement. A false statement is a plausible
  alteration of what the text says, not something absurd or unrelated.
- "explanation" is one or two sentences saying why the answer is right.
- THE ANSWER MUST BE IN THE TEXT. The correct answer to every question, and
  every number or name in it, is written in the chunk you cite. The reader is
  shown the page it came from and will check it there; a page that does not
  contain the answer makes the question a lie, however sensible it looks.
- Never write a question that needs a case the text does not discuss: no
  hypotheticals, no "suppose", "imagine", "what if", no "if X were instead Y",
  no arithmetic on numbers the text does not give or on a changed premise, and
  no answer you would have to work out or invent. If the correct answer, or any
  number in the question or in it, is not written in the chunk, you may not
  ask it.
- Levels change how hard the answer is to FIND or to ASSEMBLE, never whether it
  is there:
    easy   the answer is stated plainly in one sentence;
    medium the answer is stated, but sits inside a longer sentence or passage,
           or has to be told apart from similar things the same text also says;
    hard   the answer is spread across two or more things the chunk says, and
           the reader has to put them together — and every part of the result is
           still written in the chunk.
- Ask about what the text says, never about the document itself: its title, its
  layout, its page numbers or who wrote it.
- Use "question": null ONLY for a slot whose text holds nothing a question could
  honestly be asked about. A slot is not empty because it is hard.

Write plainly.`;
}

/* ------------------------------------------------------------ reply shape */

/**
 * The SHAPE of a model reply: how long it is, and where the JSON sits in it.
 * Never the text. A reply can hold the reader's document, so what gets logged
 * is only counts — enough to tell whether the model wrote prose before or after
 * the JSON, which is a cost that is otherwise invisible: those tokens are paid
 * for and thrown away by `parseJsonObject`.
 */
export type ReplyShape = {
  chars: number;
  /** Characters from the first `{` to the last `}`, inclusive. 0 if there is none. */
  jsonChars: number;
  /** Characters before the first `{` (all of them if there is no JSON). */
  before: number;
  /** Characters after the last `}`. */
  after: number;
};

export function replyShape(text: string): ReplyShape {
  const first = text.indexOf("{");
  const last = text.lastIndexOf("}");
  if (first === -1 || last === -1 || last < first) {
    return { chars: text.length, jsonChars: 0, before: text.length, after: 0 };
  }
  return {
    chars: text.length,
    jsonChars: last - first + 1,
    before: first,
    after: text.length - last - 1,
  };
}

/* ------------------------------------------------------ why a slot was lost */

/**
 * Who gave up on the slot. `declined` is the MODEL saying nothing could be asked;
 * every other reason is OUR check refusing a question the model did write. The
 * difference is the whole diagnosis when a quiz comes out partial: a model
 * declining a legitimate chunk is a real shortfall, and a check refusing
 * legitimate questions is a false rejection, and both look the same in a status.
 */
export function rejectedBy(reason: RejectReason | "not_stored"): "model" | "check" {
  return reason === "declined" ? "model" : "check";
}

/**
 * The reason as one sentence the model can act on, for the retry. A slot that is
 * retried is told why it failed — rejecting on the first attempt burns a slot for
 * what may be a slip the model would fix if told. Carries the offending NUMBERS
 * (the model's own, short) and never the question's words.
 */
export function reasonSentence(reason: RejectReason, values?: string[]): string {
  switch (reason) {
    case "declined":
      return "you answered that nothing could be asked about it. If the text says anything a question can honestly be asked about, ask about that.";
    case "bad_stem":
      return "the question was empty.";
    case "hypothetical":
      return "the question was about a case the text does not discuss (a hypothetical, a supposition, a changed premise). Ask only about what the text says.";
    case "bad_options":
      return "a multiple choice question needs exactly four non-empty options, all different.";
    case "bad_answer":
      return "the answer was not valid for that kind of question (0-3 for multiple choice, true or false for true/false).";
    case "bad_explanation":
      return "the explanation was empty.";
    case "unknown_chunk":
      return "chunk_id was not one of the chunks under that slot's heading.";
    case "evidence_count":
      return `evidence must be one to ${EVIDENCE_MAX_SENTENCES} sentences.`;
    case "evidence_length":
      return `each evidence sentence must be ${EVIDENCE_MIN} to ${EVIDENCE_MAX} characters, unless it is one whole line or one whole sentence of the chunk (then ${EVIDENCE_MIN_WHOLE_LINE} or more).`;
    case "evidence_not_found":
      return "the evidence was not found word for word in the chunk you cited. Copy the sentence exactly.";
    case "numbers_not_in_text":
      return `the number${values && values.length > 1 ? "s" : ""} ${(values ?? []).join(", ") || "you used"} ${
        values && values.length > 1 ? "are" : "is"
      } not written in the chunk you cited. The correct answer and every number in the question must be written there; do not work anything out.`;
  }
}

/** One line of the retry prompt. */
export function retryNote(
  slot: number,
  reason: RejectReason,
  values?: string[],
): string {
  return `- Slot ${slot}: ${reasonSentence(reason, values)}`;
}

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

/* ---------------------------------------------------------- reading a reply */

export type Option = { id: string; text: string };

/**
 * One quoted sentence and the step that matched it. `text` is stored EXACTLY as
 * it matched — line breaks and all — because the stored string is what proves the
 * match; collapsing whitespace is a display concern, not a storage one.
 */
export type EvidenceItem = { text: string; match: EvidenceMatch };

/** One to three sentences. A hard answer is assembled from several statements. */
export const EVIDENCE_MAX_SENTENCES = 3;

export type ValidQuestion = {
  slot: number;
  kind: QuizKind;
  level: Level;
  stem: string;
  options: Option[];
  correct_option: string;
  explanation: string;
  evidence: EvidenceItem[];
  cite: { page: number };
  chunk_id: string;
};

/**
 * What the model wrote for a question we rejected, kept so the rejection can be
 * audited: a count of rejections with nothing to look at cannot be watched. It
 * goes to the database, never to a log.
 */
export type AttemptedQuestion = {
  stem: string;
  /** The text of the answer the model called correct, when it can be told. */
  correct_answer: string | null;
  /** The sentences it quoted, as it wrote them. */
  evidence: string[];
  chunk_id: string | null;
};

export type RejectReason =
  | "declined"
  | "bad_stem"
  | "bad_options"
  | "bad_answer"
  | "bad_explanation"
  | "unknown_chunk"
  | "evidence_count"
  | "evidence_length"
  | "evidence_not_found"
  | "hypothetical"
  | "numbers_not_in_text";

export type QuestionOutcome = {
  slot: number;
  /**
   * The model gave an explicit entry for this slot — a question or a stated
   * "nothing here". False means it said nothing at all, which is not an
   * answer: that slot is asked again by itself.
   */
  answered: boolean;
  question?: ValidQuestion;
  /** Why an answered slot produced no question. Counted, never hidden. */
  rejected?: RejectReason;
  /**
   * The offending VALUE, in a form that is safe to log: a count, a length, a
   * type, an opaque id, a numeric token, the label of the phrasing that matched.
   * Never the question's words, the evidence or any document text — those can
   * hold the reader's document. A false rejection and a real shortfall both
   * end as `partial`, and this is how they are told apart from the logs alone.
   */
  detail?: string;
  /** The offending numbers, when the reason is `numbers_not_in_text`. */
  values?: string[];
  /** The question as the model wrote it. Absent when it wrote none (`declined`). */
  attempted?: AttemptedQuestion;
};

const LETTERS = ["a", "b", "c", "d"];

const nonEmpty = (v: unknown): v is string => typeof v === "string" && v.trim().length > 0;

const clip = (s: string) => (s.length > 2000 ? s.slice(0, 2000) : s);

/** The question as written, for the audit trail. Defensive about every field: this is a rejection, so nothing can be assumed well formed. */
function attemptedOf(m: Record<string, unknown>): AttemptedQuestion {
  let correct: string | null = null;
  if (Array.isArray(m.options) && typeof m.answer === "number" && Number.isInteger(m.answer)) {
    const picked = m.options[m.answer];
    correct = typeof picked === "string" ? clip(picked) : null;
  } else if (typeof m.answer === "boolean") {
    correct = m.answer ? "True" : "False";
  }
  const evidence = (Array.isArray(m.evidence) ? m.evidence : typeof m.evidence === "string" ? [m.evidence] : [])
    .filter((e): e is string => typeof e === "string")
    .slice(0, 6)
    .map(clip);
  return {
    stem: typeof m.stem === "string" ? clip(m.stem) : "",
    correct_answer: correct,
    evidence,
    chunk_id: typeof m.chunk_id === "string" ? m.chunk_id.slice(0, 40) : null,
  };
}

/**
 * Read a reply into one outcome per slot that was asked about.
 *
 * Each question is checked against **its own slot's chunks only**: a chunk from
 * another slot is rejected, not quietly credited. Kind and level come from the
 * slot, never from the reply. Options are shuffled after validation, because
 * models put the right answer first or second far more often than chance.
 */
export function resolveQuestions(
  reply: Record<string, unknown>,
  slots: Slot[],
  chunks: Chunk[],
  seed: string,
): QuestionOutcome[] {
  const chunkById = new Map(chunks.map((c) => [c.id, c]));
  const entries = Array.isArray(reply.questions) ? reply.questions : [];
  const bySlot = new Map<number, Record<string, unknown>>();
  for (const e of entries) {
    if (!e || typeof e !== "object") continue;
    const entry = e as Record<string, unknown>;
    const key = Number(entry.slot);
    if (Number.isInteger(key) && !bySlot.has(key)) bySlot.set(key, entry);
  }

  return slots.map((slot): QuestionOutcome => {
    const entry = bySlot.get(slot.slot);
    if (!entry) return { slot: slot.slot, answered: false };

    const q = entry.question;
    if (!q || typeof q !== "object") {
      return { slot: slot.slot, answered: true, rejected: "declined" };
    }
    const m = q as Record<string, unknown>;
    const attempted = attemptedOf(m);
    const reject = (
      rejected: RejectReason,
      detail?: string,
      values?: string[],
    ): QuestionOutcome => ({
      slot: slot.slot,
      answered: true,
      rejected,
      attempted,
      ...(detail ? { detail } : {}),
      ...(values ? { values } : {}),
    });

    if (!nonEmpty(m.stem)) return reject("bad_stem", "empty stem");
    // An unmistakable "suppose / what if / if … instead": a case the text does
    // not discuss, whatever its numbers.
    const marker = hypotheticalMarker(m.stem);
    if (marker) return reject("hypothetical", `matched "${marker}"`);

    let options: Option[];
    let correct: string;
    if (slot.kind === "multiple_choice") {
      const raw = m.options;
      if (!Array.isArray(raw)) return reject("bad_options", `options is ${typeof raw}, not a list`);
      if (raw.length !== 4) return reject("bad_options", `${raw.length} options, needs 4`);
      if (!raw.every(nonEmpty)) return reject("bad_options", "a blank option");
      const texts = (raw as string[]).map((t) => t.trim());
      if (new Set(texts.map((t) => t.toLowerCase())).size !== 4) {
        return reject("bad_options", "duplicate options");
      }
      const answer = m.answer;
      if (typeof answer !== "number" || !Number.isInteger(answer) || answer < 0 || answer > 3) {
        return reject("bad_answer", `answer ${String(answer).slice(0, 20)} (${typeof answer}), needs 0-3`);
      }
      const order = shuffled([0, 1, 2, 3], `${seed}:options:${slot.slot}`);
      options = order.map((from, i) => ({ id: LETTERS[i], text: texts[from] }));
      correct = LETTERS[order.indexOf(answer)];
    } else {
      if (typeof m.answer !== "boolean") {
        return reject("bad_answer", `answer ${String(m.answer).slice(0, 20)} (${typeof m.answer}), needs true or false`);
      }
      options = [
        { id: "true", text: "True" },
        { id: "false", text: "False" },
      ];
      correct = m.answer ? "true" : "false";
    }

    if (!nonEmpty(m.explanation)) return reject("bad_explanation", "empty explanation");

    const chunkId = m.chunk_id;
    const chunk =
      typeof chunkId === "string" && slot.chunkIds.includes(chunkId)
        ? chunkById.get(chunkId)
        : undefined;
    if (!chunk) {
      return reject("unknown_chunk", `chunk_id ${String(chunkId).slice(0, 24)} is not one of this slot's chunks`);
    }

    // One to three sentences, each copied from the cited chunk and each checked
    // the way a single one was. A bare string is accepted as a list of one, so a
    // model that answers in the old shape is not penalised for the format.
    const written = (Array.isArray(m.evidence) ? m.evidence : typeof m.evidence === "string" ? [m.evidence] : [])
      .map((e) => (typeof e === "string" ? e.trim() : ""));
    // Exact duplicates are one sentence quoted twice.
    const sentences = [...new Set(written)];
    if (sentences.length === 0 || sentences.length > EVIDENCE_MAX_SENTENCES) {
      return reject("evidence_count", `${sentences.length} evidence sentence(s), needs 1-${EVIDENCE_MAX_SENTENCES}`);
    }
    const evidence: EvidenceItem[] = [];
    for (const [i, sentence] of sentences.entries()) {
      const shortButWholeLine =
        sentence.length >= EVIDENCE_MIN_WHOLE_LINE &&
        sentence.length < EVIDENCE_MIN &&
        isStandalone(sentence, chunk.text);
      if ((sentence.length < EVIDENCE_MIN && !shortButWholeLine) || sentence.length > EVIDENCE_MAX) {
        return reject("evidence_length", `evidence[${i + 1}] ${sentence.length} chars, needs ${EVIDENCE_MIN}-${EVIDENCE_MAX}`);
      }
      const match = matchEvidence(sentence, chunk.text);
      if (!match) {
        return reject(
          "evidence_not_found",
          `evidence[${i + 1}] ${sentence.length} chars, not in the chunk after exact, whitespace and typography matching`,
        );
      }
      evidence.push({ text: sentence, match });
    }

    // The answer must be findable in the cited chunk. Checked where it can be:
    // every number in the stem and in the correct answer of a multiple choice
    // question, and in the stem of a TRUE statement. A FALSE statement is an
    // alteration of the text, so its numbers are allowed to differ from it.
    const correctText = options.find((o) => o.id === correct)?.text ?? "";
    const claimed =
      slot.kind === "multiple_choice"
        ? [m.stem as string, correctText]
        : correct === "true"
          ? [m.stem as string]
          : [];
    const missing = numbersNotInText(claimed, chunk.text);
    if (missing.length > 0) {
      return reject(
        "numbers_not_in_text",
        `numbers [${missing.join(", ")}] not in the chunk; it gives ${numbersGivenCount(chunk.text)} number(s)`,
        missing,
      );
    }

    return {
      slot: slot.slot,
      answered: true,
      question: {
        slot: slot.slot,
        kind: slot.kind,
        level: slot.level,
        stem: (m.stem as string).trim(),
        options,
        correct_option: correct,
        explanation: (m.explanation as string).trim(),
        evidence,
        cite: { page: chunk.page },
        chunk_id: chunk.id,
      },
    };
  });
}

/* ------------------------------------------------------------------ finish */

/**
 * Where a question sits while its run is still being written.
 *
 * Far above any real position, so a question written by a RESUME can never
 * collide with the compacted 1..N of the questions already there. It did, in
 * the first design: a partial run is compacted at the end, a resume then wrote
 * its missing slot at `position = slot`, and `ON CONFLICT DO NOTHING` dropped it
 * silently — the quiz stayed partial forever and nothing said why.
 */
export const IN_FLIGHT_BASE = 100_000;

export function inFlightPosition(slot: number): number {
  return IN_FLIGHT_BASE + slot;
}

/**
 * The updates that leave a run's questions numbered 1..N in the order of the
 * document, as a sequence to apply ONE AT A TIME.
 *
 * A quiz that came up short has gaps, and a reader should see questions 1, 2, 3
 * — not 1, 2, 5. And the order is the order of the slices, which a resume
 * breaks if it sorted by position instead of by slot.
 *
 * The unique (run_id, position) is checked per row, not per statement, so the
 * renumbering cannot move a row onto a position another row still holds.
 * Two phases: first lift everything that sits low up to `IN_FLIGHT_BASE + slot`
 * (disjoint from every final position and from each other, since a slot is
 * unique), then write the final numbers into the now-empty 1..N. Nothing
 * collides at any step; the test applies the plan against a table that refuses
 * a duplicate to prove it.
 *
 * Returns nothing when the run is already numbered 1..N in slot order.
 */
export function planPositions(
  rows: { id: string; slot: number; position: number }[],
): { id: string; position: number }[] {
  const bySlot = [...rows].sort((a, b) => a.slot - b.slot);
  if (bySlot.every((r, i) => r.position === i + 1)) return [];

  const plan: { id: string; position: number }[] = [];
  for (const r of bySlot) {
    if (r.position < IN_FLIGHT_BASE) plan.push({ id: r.id, position: inFlightPosition(r.slot) });
  }
  bySlot.forEach((r, i) => plan.push({ id: r.id, position: i + 1 }));
  return plan;
}

export type FinishState = {
  status: "ready" | "partial" | "failed";
  errorCode: string | null;
};

/**
 * Whether the quiz is complete, decided from counts and nothing else.
 *
 * `delivered` is measured against `slotCount` (what was actually owed), and a
 * slot lost to a failed evidence check is a slot lost: it is not delivered, so
 * the quiz is partial. It cannot disappear into a shorter quiz that presents
 * itself as complete.
 *
 * The reason is the most specific one available: the API stopping the run
 * first, then slots that were asked and produced nothing valid, then — only if
 * every owed slot was filled — a request that exceeded what the text supports,
 * which should have been refused before any model call and is recorded if it
 * somehow surfaces mid-run.
 */
export function finishState(a: {
  requested: number;
  slotCount: number;
  delivered: number;
  stoppedCode: string | null;
}): FinishState {
  if (a.delivered <= 0) {
    return { status: "failed", errorCode: a.stoppedCode ?? "no_valid_questions" };
  }
  if (a.delivered < a.slotCount) {
    return { status: "partial", errorCode: a.stoppedCode ?? "questions_not_written" };
  }
  if (a.slotCount < a.requested) {
    return { status: "partial", errorCode: "too_little_text" };
  }
  return { status: "ready", errorCode: null };
}
