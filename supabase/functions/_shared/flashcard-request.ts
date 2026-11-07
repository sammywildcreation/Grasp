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
 *   2. invalid request        — 400, nothing to do with the document
 *   3. asked for too many     — 422, with the number the text supports
 *   4. a set exists          — 409, until `replace: true`
 *   5. go
 *
 * There is no "session in progress" refusal any more (Sam, 7 Oct 2026): a daily-
 * review product has abandoned sessions constantly, so an open session must not
 * stop anyone making new cards. A replacement deletes the reader's sessions
 * explicitly instead (`planSwap`), and the replace warning already says the cards go.
 * Capacity itself is answered before any of this (see the function), because it
 * costs nothing and the form needs it to offer a number.
 *
 * MIRRORED, and kept as two files ON PURPOSE (Sam, 10 Oct 2026). This pair and the two
 * `index.ts` glue files are the only place the mirroring rule still applies: a fix to the checks they
 * share MUST be made in quiz-request.ts too. They stay apart because the duplication is small and stable,
 * and because this is where the two tools diverge on POLICY (the quiz refuses while an attempt is open;
 * flashcards deliberately do not): two files keep that visible instead of burying it in a parameter.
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

  if (body.resume === true) {
    if (!prior?.live_set_run_id || prior.status !== "partial") {
      return refuse(409, { error: "nothing_to_resume" });
    }
    return { kind: "resume" };
  }

  const title = typeof body.title === "string" ? body.title.trim() : "";
  const count = Number(body.count);
  if (!title) return refuse(400, { error: "Missing title" });
  // A source that can carry fewer than the smallest count is offered what it CAN carry: refusing is right only when it can carry
  // none. So a count below the smallest is accepted when it is exactly the capacity, and in no other case. MIRRORS quiz-request.ts
  // (the mirroring rule): the same line, the same reason, made in the same piece of work.
  const whatItCanCarry = Number.isInteger(count) && count >= 1 && count < COUNTS[0] && count === a.capacity;
  if (!(COUNTS as readonly number[]).includes(count) && !whatItCanCarry) {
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
