/**
 * Claiming an activity for a generation, so only one runs per source.
 *
 * One source was generated seven times in seventeen minutes because nothing
 * stopped a second request starting on top of the first. This is the guard,
 * lifted out of generate-summary so the quiz is guarded the same way and the
 * two cannot drift. It is pure: the database is a `ClaimStore`, so the claim's
 * logic is tested here with a fake and its SQL is proved separately.
 */

/**
 * The longest a healthy run can go without touching its row, and so the window
 * inside which a second request for the same source is refused.
 *
 * **The one definition.** The UI's `STALLED_AFTER_MS` (lib/stall.ts) is derived
 * from this, and the generators import it; nothing else may write the number
 * down. It used to exist three times, held together by a test that read one
 * copy as text — see CLAUDE.md for why that was worse than it sounds.
 */
export const RUNNING_WINDOW_MS = 4 * 60_000;

/** A row touched inside the window by a run that is going is somebody's work. */
export function isRunning(
  row: { status: string; updated_at: string | null },
  windowMs: number,
  now = Date.now(),
): boolean {
  return (
    (row.status === "processing" || row.status === "pending") &&
    !!row.updated_at &&
    now - new Date(row.updated_at).getTime() < windowMs
  );
}

export type ClaimStore = {
  /**
   * ONE conditional statement: update the row unless it is running. Not a read
   * followed by a write — the condition is evaluated by the database against
   * the row as it is when the update runs, which is what holds when two
   * requests arrive together. `claimed` is false for whoever loses.
   */
  updateIfIdle(
    id: string,
    values: Record<string, unknown>,
    cutoffIso: string,
  ): Promise<{ claimed: boolean } | { error: string }>;
  /** A first-ever request: unique (source_id, kind) fails a second insert. */
  insert(
    values: Record<string, unknown>,
  ): Promise<{ id: string } | { conflict: true } | { error: string }>;
  /** After losing an insert, the id of the row that won it. */
  findId(): Promise<string | null>;
};

export type ClaimResult =
  | { ok: true; activityId: string }
  | {
      ok: false;
      reason: "already_running";
      activityId: string;
      /** Which statement lost, so the caller can log it as it always has. */
      via: "update" | "insert";
    }
  | { ok: false; reason: "error"; message: string };

export async function claimActivity(opts: {
  store: ClaimStore;
  prior: { id: string } | null;
  values: Record<string, unknown>;
  windowMs: number;
  now?: number;
}): Promise<ClaimResult> {
  const { store, prior, values, windowMs } = opts;

  if (prior) {
    const cutoff = new Date((opts.now ?? Date.now()) - windowMs).toISOString();
    const result = await store.updateIfIdle(prior.id, values, cutoff);
    if ("error" in result) return { ok: false, reason: "error", message: result.error };
    if (!result.claimed) {
      return { ok: false, reason: "already_running", activityId: prior.id, via: "update" };
    }
    return { ok: true, activityId: prior.id };
  }

  const created = await store.insert(values);
  if ("conflict" in created) {
    const winner = await store.findId();
    return { ok: false, reason: "already_running", activityId: winner ?? "", via: "insert" };
  }
  if ("error" in created) return { ok: false, reason: "error", message: created.error };
  return { ok: true, activityId: created.id };
}
