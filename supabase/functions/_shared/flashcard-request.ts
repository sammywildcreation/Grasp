/**
 * What to do with a request to make a set, decided from facts already read.
 *
 * Pure so the ORDER of the answers can be tested, because the order is the
 * behaviour: a set that is being written must be answered "already running",
 * not "would you like to replace it"; and everything the reader can fix for
 * free is said before anything costs money.
 *
 * The order is:
 *   1. already running        — attach to it, whatever else was asked
 *   2. session in progress    — 409, naming the session: a run would delete it
 *                               (a replacement) or renumber it (a resume)
 *   3. invalid request        — 400, nothing to do with the document
 *   3. asked for too many     — 422, with the number the text supports
 *   4. a set exists          — 409, until `replace: true`
 *   5. go
 * Capacity itself is answered before any of this (see the function), because it
 * costs nothing and the form needs it to offer a number.
 *
 * MIRRORED. flashcard-request.ts is a copy of quiz-request.ts on purpose (CLAUDE.md, "Flashcard
 * generator"): a fix to either MUST be made in both until they are generalised.
 */
import { COUNTS } from "./flashcards.ts";
import { isRunning } from "./claim.ts";

export type Scope =
  | { kind: "document" }
  | { kind: "section"; title: string; from_page: number; to_page: number };

export type FlashcardConfig = {
  title: string;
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
  live_set_run_id: string | null;
};

export type Decision =
  | { kind: "refuse"; status: number; body: Record<string, unknown> }
  | { kind: "new"; cfg: FlashcardConfig }
  | { kind: "resume" };

export function decideStart(a: {
  body: Record<string, unknown>;
  /** Present for a new set; a resume uses the scope its run was made with. */
  scope: Scope | undefined;
  capacity: number;
  prior: Prior | null;
  /** The title of the set that would be replaced, if one exists. */
  liveTitle: string | null;
  /**
   * A session at this set that has not finished, if there is one. The
   * database refuses the run too (flashcards_session_in_progress); this is the same
   * rule said BEFORE the claim, with the session's id so the reader can be
   * offered the two things they can do about it: finish it, or discard it.
   */
  session: { id: string } | null;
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
  // a replacement deletes the session with its run, so someone three cards
  // in would lose it mid-answer. Refusing, and saying why, is the honest version.
  if (a.session) {
    return refuse(409, { error: "session_in_progress", sessionId: a.session.id });
  }

  if (body.resume === true) {
    if (!prior?.live_set_run_id || prior.status !== "partial") {
      return refuse(409, { error: "nothing_to_resume" });
    }
    return { kind: "resume" };
  }

  const title = typeof body.title === "string" ? body.title.trim() : "";
  const count = Number(body.count);
  if (!title) return refuse(400, { error: "Missing title" });
  if (!(COUNTS as readonly number[]).includes(count)) {
    return refuse(400, { error: `count must be one of ${COUNTS.join(", ")}` });
  }

  // "This document is shorter than that" is a fact about the document, known
  // without a model call. It is said before anything is spent, with the number
  // the text can support — not discovered after, as a short set marked partial.
  if (count > a.capacity) {
    return refuse(422, { error: "exceeds_capacity", capacity: a.capacity, requested: count });
  }

  if (prior?.live_set_run_id && body.replace !== true) {
    return refuse(409, { error: "would_replace", title: a.liveTitle, status: prior.status });
  }

  return {
    kind: "new",
    cfg: {
      title,
      requested_count: count,
      scope: a.scope ?? { kind: "document" },
      slot_count: Math.min(count, a.capacity),
    },
  };
}

/**
 * The database refuses a run start while a session is in progress, and that
 * can happen AFTER the check above if a session began in between. The refusal
 * arrives as an error from the claim; this turns it back into the same answer
 * the pre-check would have given, instead of a 500 that says nothing.
 */
export function classifyClaimError(
  message: string,
): { status: number; body: Record<string, unknown> } | null {
  if (/flashcards_session_in_progress/.test(message)) {
    return { status: 409, body: { error: "session_in_progress" } };
  }
  return null;
}
