/**
 * Rows whose file never arrived (22 Nov 2026, Sam's ruling): the file never reached storage, so there is nothing to retry and nothing to show, and
 * a dead entry that looks like a real source is worse than none. The row is deleted.
 *
 * Deleting needs the connection that just failed, so a delete that cannot be made is KEPT and tried again: on a backoff, and at once when the browser
 * says the network is back. The queue lives for the tab, not for the screen that asked (leaving the upload page must not drop it). A delete that can
 * never work (the tab is closed while offline) is why a stuck row SAYS so in the lists and the source page checks its file (`lib/stuck-source.ts`, `lib/source-file.ts`).
 */
export type RemoveResult = "done" | "retry";

export type OrphanDeps = {
  remove: (sourceId: string) => Promise<RemoveResult>;
  setTimer: (fn: () => void, ms: number) => unknown;
  clearTimer: (handle: unknown) => void;
  /** Subscribe to "the network may be back". Returns the unsubscribe. */
  onOnline: (fn: () => void) => () => void;
};

/** Seconds between tries: quick at first (a blip), then steady. */
export const ORPHAN_BACKOFF_MS = [5_000, 10_000, 20_000, 30_000] as const;
/** After this many tries in a row the queue stops asking by itself (the read filter hides the row); the next `online` event starts it again. */
export const ORPHAN_MAX_TRIES = 8;

export function createOrphanQueue(deps: OrphanDeps) {
  const tries = new Map<string, number>();
  let timer: unknown = null;
  let off: (() => void) | null = null;
  let busy = false;

  const stop = () => {
    if (timer !== null) deps.clearTimer(timer);
    timer = null;
    if (tries.size === 0 && off) {
      off();
      off = null;
    }
  };

  const schedule = () => {
    if (timer !== null || tries.size === 0) return;
    const waiting = [...tries.values()].filter((n) => n < ORPHAN_MAX_TRIES);
    if (waiting.length === 0) return;
    const step = Math.min(...waiting) - 1;
    timer = deps.setTimer(() => {
      timer = null;
      void sweep();
    }, ORPHAN_BACKOFF_MS[Math.min(Math.max(step, 0), ORPHAN_BACKOFF_MS.length - 1)]);
  };

  async function sweep(force = false) {
    if (busy) return;
    busy = true;
    try {
      for (const id of [...tries.keys()]) {
        const n = tries.get(id) ?? 0;
        if (!force && n >= ORPHAN_MAX_TRIES) continue;
        let result: RemoveResult;
        try {
          result = await deps.remove(id);
        } catch {
          result = "retry";
        }
        if (result === "done") tries.delete(id);
        else tries.set(id, force ? 1 : n + 1);
      }
    } finally {
      busy = false;
    }
    if (tries.size === 0) stop();
    else schedule();
  }

  return {
    /** Delete this row, now, and keep trying until it is gone. */
    add(sourceId: string) {
      if (!tries.has(sourceId)) tries.set(sourceId, 0);
      if (!off) {
        off = deps.onOnline(() => {
          if (timer !== null) deps.clearTimer(timer);
          timer = null;
          void sweep(true);
        });
      }
      return sweep();
    },
    /** The row is wanted after all (a retry reuses it): stop trying to delete it. */
    cancel(sourceId: string) {
      tries.delete(sourceId);
      if (tries.size === 0) stop();
    },
    pending: () => [...tries.keys()],
  };
}
