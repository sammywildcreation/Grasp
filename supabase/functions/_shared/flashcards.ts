/**
 * Flashcards, without the model or the database.
 *
 * The quiz's shape (see quiz.ts, which this is a sibling of): the document is cut
 * into as many equal slices as there are cards, one card is owed from each, a
 * slice that produced no valid card is a counted loss that makes the set
 * `partial`, and every card carries the page it came from and one to three
 * sentences copied from that page, checked against it. The checks themselves are
 * the shared ones in evidence.ts.
 *
 * What differs is the unit. A card has no kind and no level, so a slot is just a
 * slice; a card is a question and an answer, and the explanation is Grasp's own
 * words and is NOT checked (see the prompt, and CLAUDE.md).
 *
 * TEMPORARY DUPLICATION. quiz-run.ts / flashcard-run.ts, quiz-cancel.ts /
 * flashcard-cancel.ts, quiz-request.ts / flashcard-request.ts and the two Edge
 * Functions are siblings, copied on purpose and to be generalised once both
 * exist (CLAUDE.md names the piece). Until then a fix to one MUST be mirrored in
 * the other. The helpers re-exported below still live in quiz.ts for the same
 * reason.
 */
import type { Chunk } from "./citations.ts";
import { renderChunks } from "./citations.ts";
import {
  EVIDENCE_MAX,
  EVIDENCE_MAX_SENTENCES,
  EVIDENCE_MIN,
  EVIDENCE_MIN_WHOLE_LINE,
  hypotheticalMarker,
  isStandalone,
  matchEvidence,
  numbersGivenCount,
  numbersNotInText,
  type EvidenceItem,
} from "./evidence.ts";
import { askableChunks, cutSlices } from "./slots.ts";

// Generic helpers that still live in quiz.ts. Re-exported so everything in the
// flashcard path has one front door; the generalisation piece moves them.
export {
  IN_FLIGHT_BASE,
  inFlightPosition,
  planPositions,
  replyShape,
  type ReplyShape,
} from "./quiz.ts";

/**
 * The model's stated reason for a null card is kept, clipped to this. It is the
 * model's own words and may quote the document, so it goes to the database and
 * NEVER to a log.
 */
export const REASON_MAX = 500;

/** The counts the form offers: the quiz's, by ruling. */
export const COUNTS = [5, 10, 15, 20] as const;

/**
 * Length guards on what the model writes. UNTUNED, like the call sizes: they
 * exist to catch a runaway reply, not to shape a card, and are to be moved from
 * a real run's figures. A card that trips one is rejected `too_long`.
 */
export const QUESTION_MAX = 300;
export const ANSWER_MAX = 500;
export const EXPLANATION_MAX = 600;

/** One card owed, and everything fixed about it before the model is asked. */
export type Slot = {
  /** 1-based, and the card's position in the set. */
  slot: number;
  chunkIds: string[];
};

/* ------------------------------------------------------------------- slots */

/**
 * How many cards a scope can support: the chunks long enough to carry one. The
 * same askable-chunk filter as the quiz, so the number the reader is shown before
 * they spend is a fact about the document and not a promise a slot cannot keep.
 */
export function flashcardCapacity(chunks: Chunk[]): number {
  return askableChunks(chunks).length;
}

/**
 * Cut the chunk list into equal contiguous slices, one per card. Cut over the
 * ASKABLE chunks only and never more slices than there are such chunks; the
 * filter is here so no caller can forget it and capacity can never promise a slot
 * this function will not cut.
 */
export function allocateSlots(allChunks: Chunk[], count: number): Slot[] {
  const chunks = askableChunks(allChunks);
  const n = Math.min(count, chunks.length);
  if (n <= 0) return [];
  return cutSlices(chunks, n).map((chunkIds, i) => ({ slot: i + 1, chunkIds }));
}

/* ----------------------------------------------------------------- prompts */

export function slotHeading(slot: Slot): string {
  return `=== Slot ${slot.slot} ===`;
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
 * The prompt for writing cards.
 *
 * `retry` is the second attempt at slots that came back unfilled. It names that
 * and restates the evidence rule, because an unfilled slot is mostly a failed
 * evidence check, and "try again" without saying why repeats the failure.
 */
export function cardsPrompt(retry: boolean, notes: string[] = []): string {
  return `You write flashcards for someone studying alone from their own document.

You are given several slots. Each starts with a heading like "=== Slot 3 ===" and
is followed by the text its card must be written from, as chunks. Each chunk
starts with its id in square brackets, like [c007].${
    retry
      ? `

An earlier pass wrote no valid card for these slots. The usual reason is the
evidence: it must be copied from the chunk exactly, word for word, and nothing
about it may be paraphrased, shortened with an ellipsis or wrapped in quotation
marks.${
          notes.length > 0
            ? `

Why each slot was rejected:
${notes.join("\n")}`
            : ""
        }`
      : ""
  }

Return JSON only, matching exactly:

{"cards": [{"slot": number, "card": <card> | null, "reason": string}]}

A <card> is:
{"question": string, "answer": string, "explanation": string, "evidence": [string], "chunk_id": string}

Rules:
- Give EXACTLY ONE entry for EVERY slot listed, in order. Never skip a slot and
  never merge two slots into one entry.
- Write each card from its own slot's text only. "chunk_id" is the id of a chunk
  that appears under THAT slot's heading, and only such an id. Never invent one.
- If two slots would produce the same question, write a different question for
  one of them from other material in its slot. Do not return null to avoid a
  repeat. Return null only when a slot's text holds nothing worth a card at all.
- The question stands on its own: it makes sense with the document closed. Never
  write "according to the text", "in the passage", "on this page" or "the
  author". Ask one thing.
- The answer is short: a phrase, or one or two sentences, in the document's own
  terms. It is what the reader should be able to say from memory.
- "evidence" is ONE TO THREE sentences copied word for word from that chunk,
  which together show where the answer comes from. Give one when a single
  sentence states the answer. When the answer is put together from several
  statements, give EVERY statement it depends on, up to three: the reader is shown
  these and will take them to be the whole of the support. Each is checked
  against the chunk, so do not paraphrase, and do not add quotation marks or an
  ellipsis.
- THE ANSWER MUST BE IN THE TEXT. The answer to every card, and every number or
  name in it, is written in the chunk you cite. The reader is shown the page it
  came from and will check it there; a page that does not contain the answer makes
  the card a lie, however sensible it looks.
- Never write a card that needs a case the text does not discuss: no
  hypotheticals, no "suppose", "imagine", "what if", no "if X were instead Y", no
  arithmetic on numbers the text does not give or on a changed premise, and no
  answer you would have to work out or invent. If the answer, or any number in the
  question or in it, is not written in the chunk, you may not ask it.
- "explanation" is one or two sentences. It may only restate or connect what the
  cited chunk says. Add no fact, example, number or name the chunk does not
  contain, and never use outside knowledge. The reader will see it beside the
  quoted evidence and must be able to tell that it is your wording and not the
  document's.
- When "card" is null, add "reason": one sentence saying why nothing could be
  asked. Leave "reason" out otherwise.`;
}

/* ------------------------------------------------------ why a slot was lost */

export type RejectReason =
  | "declined"
  | "bad_shape"
  | "bad_question"
  | "bad_answer"
  | "bad_explanation"
  | "too_long"
  | "unknown_chunk"
  | "evidence_count"
  | "evidence_length"
  | "evidence_not_found"
  | "hypothetical"
  | "numbers_not_in_text";

/**
 * Who gave up on the slot. `declined` is the MODEL saying nothing could be asked;
 * every other reason is OUR check refusing a card the model did write. The
 * difference is the whole diagnosis when a set comes out partial.
 */
export function rejectedBy(reason: RejectReason | "not_stored"): "model" | "check" {
  return reason === "declined" ? "model" : "check";
}

/**
 * The reason as one sentence the model can act on, for the retry. Carries the
 * offending NUMBERS (the model's own, short) and never the card's words.
 */
export function reasonSentence(reason: RejectReason, values?: string[]): string {
  switch (reason) {
    case "declined":
      return "you answered that nothing could be asked about it. If the text says anything a card can honestly be written about, write about that.";
    case "bad_shape":
      return 'each entry must be exactly {"slot": number, "card": {...}} or {"slot": number, "card": null, "reason": string}. "card" must be an object or null: never a string, never missing, and its fields never beside "slot".';
    case "bad_question":
      return "the question was empty.";
    case "bad_answer":
      return "the answer was empty.";
    case "bad_explanation":
      return "the explanation was empty.";
    case "too_long":
      return `keep the question under ${QUESTION_MAX} characters, the answer under ${ANSWER_MAX} and the explanation under ${EXPLANATION_MAX}.`;
    case "hypothetical":
      return "the question was about a case the text does not discuss (a hypothetical, a supposition, a changed premise). Ask only about what the text says.";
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
      } not written in the chunk you cited. The answer and every number in the question must be written there; do not work anything out.`;
  }
}

/** One line of the retry prompt. */
export function retryNote(slot: number, reason: RejectReason, values?: string[]): string {
  return `- Slot ${slot}: ${reasonSentence(reason, values)}`;
}

/* ---------------------------------------------------------- reading a reply */

export type ValidCard = {
  slot: number;
  question: string;
  answer: string;
  explanation: string;
  evidence: EvidenceItem[];
  /** Taken from the cited chunk, never from the model. */
  page: number;
  chunk_id: string;
};

/**
 * What the model wrote for a card we rejected, kept so the rejection can be
 * audited. It goes to the database, never to a log.
 */
export type AttemptedCard = {
  question: string;
  answer: string;
  /** The sentences it quoted, as it wrote them. */
  evidence: string[];
  chunk_id: string | null;
};

export type CardOutcome = {
  slot: number;
  /**
   * The model gave an explicit entry for this slot — a card or a stated "nothing
   * here". False means it said nothing at all, which is not an answer: that slot
   * is asked again by itself.
   */
  answered: boolean;
  card?: ValidCard;
  /** Why an answered slot produced no card. Counted, never hidden. */
  rejected?: RejectReason;
  /**
   * The offending VALUE, in a form that is safe to log: a count, a length, a
   * type, an opaque id, a numeric token, the label of the phrasing that matched.
   * Never the card's words, the evidence or any document text.
   */
  detail?: string;
  /** The offending numbers, when the reason is `numbers_not_in_text`. */
  values?: string[];
  /** The card as the model wrote it. Absent when it wrote none (`declined`). */
  attempted?: AttemptedCard;
  /**
   * What the model said when it declined (`reason` beside a null card), clipped.
   * Kept so a decline can be read and not only counted. The model's words: stored,
   * never logged.
   */
  modelReason?: string;
};

/**
 * The keys of a reply entry that may be NAMED in a log. A key the model invented
 * is model output, and model output can quote the document, so only OUR
 * vocabulary is ever written down; anything else is counted ("+N other") so the
 * log stays structural without losing the signal that something unexpected came.
 */
const KNOWN_KEYS = new Set([
  "slot", "card", "reason", "question", "answer", "explanation", "evidence", "chunk_id", "cards",
]);

/** What `card` was, as a type and a size and never a value. */
function describeCard(entry: Record<string, unknown>): string {
  if (!Object.prototype.hasOwnProperty.call(entry, "card")) return "missing";
  const c = entry.card;
  if (typeof c === "string") return `string (${c.length} chars)`;
  if (Array.isArray(c)) return `array (${c.length} items)`;
  if (c === null) return "null";
  return typeof c;
}

/**
 * The SHAPE of an entry whose `card` was not an object: what `card` was and which
 * of our own keys were present. Safe to log. Never a value, never an unknown key.
 */
export function shapeDetail(entry: Record<string, unknown>): string {
  const keys = Object.keys(entry);
  const known = keys.filter((k) => KNOWN_KEYS.has(k));
  const other = keys.length - known.length;
  return `card is ${describeCard(entry)}; keys [${known.join(", ")}${other > 0 ? `${known.length ? ", " : ""}+${other} other` : ""}]`;
}

const nonEmpty = (v: unknown): v is string => typeof v === "string" && v.trim().length > 0;

const clip = (s: string) => (s.length > 2000 ? s.slice(0, 2000) : s);

/** The card as written, for the audit trail. Defensive about every field. */
function attemptedOf(m: Record<string, unknown>): AttemptedCard {
  const evidence = (Array.isArray(m.evidence) ? m.evidence : typeof m.evidence === "string" ? [m.evidence] : [])
    .filter((e): e is string => typeof e === "string")
    .slice(0, 6)
    .map(clip);
  return {
    question: typeof m.question === "string" ? clip(m.question) : "",
    answer: typeof m.answer === "string" ? clip(m.answer) : "",
    evidence,
    chunk_id: typeof m.chunk_id === "string" ? m.chunk_id.slice(0, 40) : null,
  };
}

/**
 * Read a reply into one outcome per slot that was asked about.
 *
 * Each card is checked against **its own slot's chunks only**: a chunk from
 * another slot is rejected, not quietly credited. The page comes from the chunk.
 */
export function resolveCards(
  reply: Record<string, unknown>,
  slots: Slot[],
  chunks: Chunk[],
): CardOutcome[] {
  const chunkById = new Map(chunks.map((c) => [c.id, c]));
  const entries = Array.isArray(reply.cards) ? reply.cards : [];
  const bySlot = new Map<number, Record<string, unknown>>();
  for (const e of entries) {
    if (!e || typeof e !== "object") continue;
    const entry = e as Record<string, unknown>;
    const key = Number(entry.slot);
    if (Number.isInteger(key) && !bySlot.has(key)) bySlot.set(key, entry);
  }

  return slots.map((slot): CardOutcome => {
    const entry = bySlot.get(slot.slot);
    if (!entry) return { slot: slot.slot, answered: false };

    const c = entry.card;
    // NEVER INFER INTENT FROM THE ABSENCE OF STRUCTURE. Only an explicit
    // `"card": null` is the model declining. A missing key, a string, a number or an
    // array is a different event, and calling it a refusal invents a motive for what
    // may be a parser failure.
    if (Object.prototype.hasOwnProperty.call(entry, "card") && c === null) {
      const said = typeof entry.reason === "string" ? entry.reason.trim().slice(0, REASON_MAX) : "";
      return {
        slot: slot.slot,
        answered: true,
        rejected: "declined",
        ...(said ? { modelReason: said } : {}),
      };
    }
    if (!c || typeof c !== "object" || Array.isArray(c)) {
      // Keep what the model actually wrote, where it can be read (the database,
      // never a log): a card sent as a JSON string is read out of the string, a card
      // sent flat is read off the entry itself. What is LOGGED is structure only.
      let written: Record<string, unknown> = entry;
      if (typeof c === "string") {
        try {
          const parsed = JSON.parse(c);
          written = parsed && typeof parsed === "object" && !Array.isArray(parsed)
            ? (parsed as Record<string, unknown>)
            : { question: c };
        } catch {
          written = { question: c };
        }
      }
      return {
        slot: slot.slot,
        answered: true,
        rejected: "bad_shape",
        detail: shapeDetail(entry),
        attempted: attemptedOf(written),
      };
    }
    const m = c as Record<string, unknown>;
    const attempted = attemptedOf(m);
    const reject = (
      rejected: RejectReason,
      detail?: string,
      values?: string[],
    ): CardOutcome => ({
      slot: slot.slot,
      answered: true,
      rejected,
      attempted,
      ...(detail ? { detail } : {}),
      ...(values ? { values } : {}),
    });

    if (!nonEmpty(m.question)) return reject("bad_question", "empty question");
    // An unmistakable "suppose / what if / if … instead": a case the text does
    // not discuss, whatever its numbers.
    const marker = hypotheticalMarker(m.question);
    if (marker) return reject("hypothetical", `matched "${marker}"`);
    if (!nonEmpty(m.answer)) return reject("bad_answer", "empty answer");
    if (!nonEmpty(m.explanation)) return reject("bad_explanation", "empty explanation");
    if (m.question.length > QUESTION_MAX || m.answer.length > ANSWER_MAX || m.explanation.length > EXPLANATION_MAX) {
      return reject(
        "too_long",
        `question ${m.question.length}, answer ${m.answer.length}, explanation ${m.explanation.length} chars`,
      );
    }

    const chunkId = m.chunk_id;
    const chunk =
      typeof chunkId === "string" && slot.chunkIds.includes(chunkId)
        ? chunkById.get(chunkId)
        : undefined;
    if (!chunk) {
      return reject("unknown_chunk", `chunk_id ${String(chunkId).slice(0, 24)} is not one of this slot's chunks`);
    }

    // One to three sentences, each copied from the cited chunk. A bare string is
    // accepted as a list of one.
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

    // The answer must be findable in the cited chunk. Every number in the
    // question and in the answer must be given by the chunk: a card has no
    // "false statement" whose numbers may differ.
    const missing = numbersNotInText([m.question, m.answer], chunk.text);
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
      card: {
        slot: slot.slot,
        question: m.question.trim(),
        answer: m.answer.trim(),
        explanation: m.explanation.trim(),
        evidence,
        page: chunk.page,
        chunk_id: chunk.id,
      },
    };
  });
}

/* ------------------------------------------------------------------ finish */

export type FinishState = {
  status: "ready" | "partial" | "failed";
  errorCode: string | null;
};

/**
 * Whether the set is complete, decided from counts and nothing else. `delivered`
 * is measured against `slotCount` (what was actually owed), so a slot lost to a
 * failed check is a slot lost and the set is partial: it cannot disappear into a
 * shorter set that presents itself as complete.
 */
export function finishState(a: {
  requested: number;
  slotCount: number;
  delivered: number;
  stoppedCode: string | null;
}): FinishState {
  if (a.delivered <= 0) {
    return { status: "failed", errorCode: a.stoppedCode ?? "no_valid_cards" };
  }
  if (a.delivered < a.slotCount) {
    return { status: "partial", errorCode: a.stoppedCode ?? "cards_not_written" };
  }
  if (a.slotCount < a.requested) {
    return { status: "partial", errorCode: "too_little_text" };
  }
  return { status: "ready", errorCode: null };
}
