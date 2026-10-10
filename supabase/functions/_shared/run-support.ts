/**
 * Pieces every generation run uses and that are not about any one tool: the in-flight
 * positions a resumed run writes at before it renumbers, the shape of a model reply
 * (counts only), and who rejected a slot. (The final state is NOT here: its error codes are each tool's own words, `questions_not_written` vs `cards_not_written`, and stay in quiz.ts and flashcards.ts.)
 *
 * Moved here from quiz.ts (the flashcard path used to re-export them from there). quiz.ts and
 * flashcards.ts re-export these names, so nothing that imports them changed.
 */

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

/**
 * Who gave up on the slot. `declined` is the MODEL saying nothing could be asked; every other
 * reason, and `not_stored`, is OUR side. The difference is the whole diagnosis when a run comes
 * out partial. Generic over the reason names, which differ per tool, and byte-for-byte the rule
 * both tools had.
 */
export function rejectedBy(reason: string): "model" | "check" {
  return reason === "declined" ? "model" : "check";
}
