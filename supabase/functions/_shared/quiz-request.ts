/**
 * What to do with a request to make a quiz, decided from facts already read.
 *
 * Pure so the ORDER of the answers can be tested, because the order is the
 * behaviour: a quiz that is being written must be answered "already running",
 * not "would you like to replace it"; and everything the reader can fix for
 * free is said before anything costs money.
 *
 * The order is:
 *   1. already running        — attach to it, whatever else was asked
 *   2. attempt in progress    — 409, naming the attempt: a run would delete it
 *                               (a replacement) or renumber it (a resume)
 *   3. invalid request        — 400, nothing to do with the document
 *   3. asked for too many     — 422, with the number the text supports
 *   4. a quiz exists          — 409, until `replace: true`
 *   5. go
 * Capacity itself is answered before any of this (see the function), because it
 * costs nothing and the form needs it to offer a number.
 *
 * MIRRORED, and kept as two files ON PURPOSE (Sam, 10 Oct 2026). This pair and the two
 * `index.ts` glue files are the only place the mirroring rule still applies: a fix to the checks they
 * share MUST be made in flashcard-request.ts too. They stay apart because the duplication is small and stable,
 * and because this is where the two tools diverge on POLICY (the quiz refuses while an attempt is open;
 * flashcards deliberately do not): two files keep that visible instead of burying it in a parameter.
 */
import { COUNTS, type Difficulty, type QuestionType } from "./quiz.ts";
import { isRunning } from "./claim.ts";

export type Scope =
  | { kind: "document" }
  | { kind: "section"; title: string; from_page: number; to_page: number };

export type QuizConfig = {
  title: string;
  question_type: QuestionType;
  difficulty: Difficulty;
  requested_count: number;
  scope: Scope;
  slot_count: number;
};

export function parseScope(raw: unknown, pageCount: number | null): Scope | string {
  if (raw === undefined || raw === null) return { kind: "document" };
  const s = raw as Record<string, unknown>;
  if (s.kind === "document") return { kind: "document" };
  if (s.kind === "section") {
    const from = Number(s.from_page);
    const to = Number(s.to_page);
    if (
      typeof s.title !== "string" ||
      !Number.isInteger(from) ||
      !Number.isInteger(to) ||
      from < 1 ||
      to < from ||
      (pageCount !== null && to > pageCount)
    ) {
      return "scope is not a valid section of this document";
    }
    return { kind: "section", title: s.title.trim(), from_page: from, to_page: to };
  }
  return "scope.kind must be document or section";
}

export type Prior = {
  id: string;
  status: string;
  updated_at: string | null;
  live_run_id: string | null;
};

export type Decision =
  | { kind: "refuse"; status: number; body: Record<string, unknown> }
  | { kind: "new"; cfg: QuizConfig }
  | { kind: "resume" };

export function decideStart(a: {
  body: Record<string, unknown>;
  /** Present for a new quiz; a resume uses the scope its run was made with. */
  scope: Scope | undefined;
  capacity: number;
  prior: Prior | null;
  /** The title of the quiz that would be replaced, if one exists. */
  liveTitle: string | null;
  /**
   * An attempt at this quiz that has not finished, if there is one. The
   * database refuses the run too (quiz_attempt_in_progress); this is the same
   * rule said BEFORE the claim, with the attempt's id so the reader can be
   * offered the two things they can do about it: finish it, or discard it.
   */
  attempt: { id: string } | null;
  windowMs: number;
  now?: number;
}): Decision {
  const { body, prior } = a;
  const refuse = (status: number, b: Record<string, unknown>): Decision => ({
    kind: "refuse",
    status,
    body: b,
  });

  if (prior && isRunning(prior, a.windowMs, a.now)) {
    return refuse(409, { error: "already_running", status: "processing", activityId: prior.id });
  }

  // The same rule as the database's, and the reason is the reader's to act on:
  // a replacement deletes the attempt with its run, so someone three questions
  // in would lose it mid-answer. Refusing, and saying why, is the honest version.
  if (a.attempt) {
    return refuse(409, { error: "attempt_in_progress", attemptId: a.attempt.id });
  }

  if (body.resume === true) {
    if (!prior?.live_run_id || prior.status !== "partial") {
      return refuse(409, { error: "nothing_to_resume" });
    }
    return { kind: "resume" };
  }

  const title = typeof body.title === "string" ? body.title.trim() : "";
  const count = Number(body.count);
  const type = body.questionType;
  const difficulty = body.difficulty;
  if (!title) return refuse(400, { error: "Missing title" });
  // A source that can carry fewer than the smallest count is offered what it CAN carry (7 Nov 2026): refusing is right only
  // when it can carry none. So a count below the smallest is accepted when it is exactly the capacity, and in no other case
  // (a count of 3 against a capacity of 10 is still a 400). The quiz's own rule: the flashcards' request does not offer it.
  const whatItCanCarry = Number.isInteger(count) && count >= 1 && count < COUNTS[0] && count === a.capacity;
  if (!(COUNTS as readonly number[]).includes(count) && !whatItCanCarry) {
    return refuse(400, { error: `count must be one of ${COUNTS.join(", ")}` });
  }
  if (!["multiple_choice", "true_false", "mixed"].includes(type as string)) {
    return refuse(400, { error: "questionType is not valid" });
  }
  if (!["easy", "medium", "hard", "mixed"].includes(difficulty as string)) {
    return refuse(400, { error: "difficulty is not valid" });
  }

  // "This document is shorter than that" is a fact about the document, known
  // without a model call. It is said before anything is spent, with the number
  // the text can support — not discovered after, as a short quiz marked partial.
  if (count > a.capacity) {
    return refuse(422, { error: "exceeds_capacity", capacity: a.capacity, requested: count });
  }

  if (prior?.live_run_id && body.replace !== true) {
    return refuse(409, { error: "would_replace", title: a.liveTitle, status: prior.status });
  }

  return {
    kind: "new",
    cfg: {
      title,
      question_type: type as QuestionType,
      difficulty: difficulty as Difficulty,
      requested_count: count,
      scope: a.scope ?? { kind: "document" },
      slot_count: Math.min(count, a.capacity),
    },
  };
}

/**
 * The database refuses a run start while an attempt is in progress, and that
 * can happen AFTER the check above if an attempt began in between. The refusal
 * arrives as an error from the claim; this turns it back into the same answer
 * the pre-check would have given, instead of a 500 that says nothing.
 */
export function classifyClaimError(
  message: string,
): { status: number; body: Record<string, unknown> } | null {
  if (/quiz_attempt_in_progress/.test(message)) {
    return { status: 409, body: { error: "attempt_in_progress" } };
  }
  return null;
}
