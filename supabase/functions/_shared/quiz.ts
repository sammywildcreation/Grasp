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
import { renderChunks } from "./citations.ts";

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
 * How many questions a scope can support. Known without a model call, so a
 * request for more is answered before a cent is spent: "this document is
 * shorter than that" is a fact about the document and not a failure, and
 * discovering it after generating is the worst place to find out.
 *
 * This is an upper bound — a chunk can be small — so a slot can still go
 * unfilled, and that is what `partial` is for.
 */
export function quizCapacity(chunks: Chunk[]): number {
  return chunks.length;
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
 * Never more slices than chunks: a slice with no text cannot be asked about.
 */
export function allocateSlots(
  chunks: Chunk[],
  count: number,
  type: QuestionType,
  difficulty: Difficulty,
  seed: string,
): Slot[] {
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
export function questionsPrompt(retry: boolean): string {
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
quotation marks.`
      : ""
  }

Return JSON only, matching exactly:

{"questions": [{"slot": number, "question": <question> | null}]}

A multiple choice <question> is:
{"stem": string, "options": [string, string, string, string], "answer": 0 | 1 | 2 | 3, "explanation": string, "evidence": string, "chunk_id": string}

A true/false <question> is:
{"stem": string, "answer": true | false, "explanation": string, "evidence": string, "chunk_id": string}

Rules:
- Give EXACTLY ONE entry for EVERY slot listed, in order. Never skip a slot and
  never merge two slots into one entry.
- Write each question from its own slot's text only, of the kind and level its
  heading names. The kind in the heading is binding.
- "chunk_id" is the id of a chunk that appears under THAT slot's heading, and
  only such an id. Never invent one.
- "evidence" is ONE sentence copied word for word from that chunk: the sentence
  that makes the answer correct. It is checked against the chunk, so do not
  paraphrase it, and do not add quotation marks or an ellipsis.
- Multiple choice: four options, exactly one correct. The three wrong ones are
  plausible to someone who skimmed the text. Never "all of the above" or "none
  of the above".
- True/false: the stem is a single statement. A false statement is a plausible
  alteration of what the text says, not something absurd or unrelated.
- "explanation" is one or two sentences saying why the answer is right.
- Levels: easy is a fact stated directly in the text; medium needs two ideas
  from the passage connected; hard asks the reader to apply or tell apart ideas
  in a new case, and is still answerable from the passage alone.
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

/* ---------------------------------------------------------------- evidence */

/** Evidence is a sentence, not a paragraph and not a fragment. */
export const EVIDENCE_MIN = 25;
export const EVIDENCE_MAX = 300;

/** Which normalisation let a match through, recorded on the question. */
export type EvidenceMatch = "exact" | "whitespace" | "typography";

const collapse = (s: string) => s.replace(/\s+/g, " ").trim();

/**
 * Fold typographic variants to plain ones. A PDF text layer and a model both
 * drift between curly and straight quotes, en and em dashes and the ellipsis
 * character without either being wrong.
 */
function fold(s: string): string {
  return collapse(
    s
      .replace(/­/g, "")
      .replace(/[‘’‚‛′]/g, "'")
      .replace(/[“”„‟″]/g, '"')
      .replace(/[‐‑‒–—―−]/g, "-")
      .replace(/…/g, "..."),
  );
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

/* ---------------------------------------------------------- reading a reply */

export type Option = { id: string; text: string };

export type ValidQuestion = {
  slot: number;
  kind: QuizKind;
  level: Level;
  stem: string;
  options: Option[];
  correct_option: string;
  explanation: string;
  evidence: string;
  evidence_match: EvidenceMatch;
  cite: { page: number };
  chunk_id: string;
};

export type RejectReason =
  | "declined"
  | "bad_stem"
  | "bad_options"
  | "bad_answer"
  | "bad_explanation"
  | "unknown_chunk"
  | "evidence_length"
  | "evidence_not_found";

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
};

const LETTERS = ["a", "b", "c", "d"];

const nonEmpty = (v: unknown): v is string => typeof v === "string" && v.trim().length > 0;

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
    const reject = (rejected: RejectReason): QuestionOutcome => ({
      slot: slot.slot,
      answered: true,
      rejected,
    });

    if (!nonEmpty(m.stem)) return reject("bad_stem");

    let options: Option[];
    let correct: string;
    if (slot.kind === "multiple_choice") {
      const raw = m.options;
      if (!Array.isArray(raw) || raw.length !== 4 || !raw.every(nonEmpty)) {
        return reject("bad_options");
      }
      const texts = (raw as string[]).map((t) => t.trim());
      if (new Set(texts.map((t) => t.toLowerCase())).size !== 4) return reject("bad_options");
      const answer = m.answer;
      if (typeof answer !== "number" || !Number.isInteger(answer) || answer < 0 || answer > 3) {
        return reject("bad_answer");
      }
      const order = shuffled([0, 1, 2, 3], `${seed}:options:${slot.slot}`);
      options = order.map((from, i) => ({ id: LETTERS[i], text: texts[from] }));
      correct = LETTERS[order.indexOf(answer)];
    } else {
      if (typeof m.answer !== "boolean") return reject("bad_answer");
      options = [
        { id: "true", text: "True" },
        { id: "false", text: "False" },
      ];
      correct = m.answer ? "true" : "false";
    }

    if (!nonEmpty(m.explanation)) return reject("bad_explanation");

    const chunkId = m.chunk_id;
    const chunk =
      typeof chunkId === "string" && slot.chunkIds.includes(chunkId)
        ? chunkById.get(chunkId)
        : undefined;
    if (!chunk) return reject("unknown_chunk");

    const evidence = typeof m.evidence === "string" ? m.evidence.trim() : "";
    if (evidence.length < EVIDENCE_MIN || evidence.length > EVIDENCE_MAX) {
      return reject("evidence_length");
    }
    const evidenceMatch = matchEvidence(evidence, chunk.text);
    if (!evidenceMatch) return reject("evidence_not_found");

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
        evidence_match: evidenceMatch,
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
