/**
 * The state machine behind `useWatchedRow`, with nothing React or Supabase in
 * it: the fetch, the subscription and the timers are handed in. That is the
 * only way to test the sequence that went wrong, because the sequence is
 * "terminal at mount, then a new run", and it cannot be staged against a live
 * channel.
 *
 * What went wrong is that the old hook latched. The first terminal row it saw
 * set a flag that made every later event and poll a no-op, for the life of the
 * component. A panel opened on a finished summary, asked for a new one, and
 * went deaf: the server wrote `processing` and then `ready` and the screen
 * never heard either. So the rules are:
 *
 *   1. A terminal row PAUSES polling. It never makes the watcher deaf.
 *   2. Any later row, from an event or a poll, is delivered. A row that is not
 *      terminal RESUMES polling.
 *   3. `refresh()` resumes polling and fetches now. It is how a caller who has
 *      just started new work says "look again" without waiting for an event
 *      that a dropped socket may never send.
 *   4. A fetch that began before an event arrived is discarded. It may be older
 *      than the event, and delivering it would put a stale terminal row on top
 *      of a fresher one — and pause polling on it.
 *   5. A failing fetch is reported once per streak and never thrown. The old
 *      hook discarded the error, so a poll that could never succeed looked
 *      exactly like a job that had not finished.
 */
export type RowWatcherDeps<T> = {
  /** The catch-up and poll read. Throws if the read failed. */
  fetchRow: () => Promise<T | null>;
  /**
   * Opens the channel. `onRow` receives every change; `onSubscribed` is called
   * once the channel is live. Returns the function that closes it.
   */
  subscribe: (onRow: (row: T) => void, onSubscribed: () => void) => () => void;
  /** Runs `fn` every `ms` until the returned function is called. */
  every: (fn: () => void, ms: number) => () => void;
  isTerminal: (row: T) => boolean;
  onRow: (row: T) => void;
  /** Started after the channel is live and before the catch-up read. */
  start?: () => Promise<void> | void;
  /**
   * Whether `start` may run now. The hook answers per watched row, so a second
   * row watched by the same component starts its own job.
   */
  claimStart?: () => boolean;
  onError?: (error: unknown) => void;
  /**
   * Called once when reads work again after `onError` was called for a streak. A caller that put a "can't reach the
   * server" message on screen takes it down with this; without it the message would outlive the problem.
   */
  onRecover?: () => void;
  /**
   * Called when `start` itself rejects (the request never reached the server). Without it the rejection was unhandled:
   * the job never started and nothing said so. The catch-up read still runs afterwards.
   */
  onStartError?: (error: unknown) => void;
  /**
   * How many reads in a row must fail before `onError` is called. 1 reports the first failure (the old behaviour, and
   * the default). A caller that shows the failure to a person asks for more, so one dropped poll on a bad connection
   * is not announced as an outage.
   */
  reportAfter?: number;
  pollMs: number;
  /** Diagnostics only; see lib/watch-debug.ts. Never changes behaviour. */
  trace?: (event: string, detail?: Record<string, unknown>) => void;
};

export function createRowWatcher<T>(deps: RowWatcherDeps<T>) {
  let closed = false;
  let cancelPoll: (() => void) | null = null;
  let unsubscribe: (() => void) | null = null;
  /** Bumped by every event, so a fetch can tell whether one arrived meanwhile. */
  let eventSeq = 0;
  /** Reads that failed in a row, and whether `onError` has been called for this streak. */
  let failures = 0;
  let reported = false;

  const trace = deps.trace ?? (() => {});

  const resumePoll = () => {
    if (closed || cancelPoll) return;
    trace("poll-resume", { pollMs: deps.pollMs });
    cancelPoll = deps.every(() => {
      trace("poll-tick");
      void fetchNow();
    }, deps.pollMs);
  };

  const pausePoll = () => {
    if (cancelPoll) trace("poll-pause");
    cancelPoll?.();
    cancelPoll = null;
  };

  const handle = (row: T, via: "event" | "fetch") => {
    if (closed) {
      trace("row-dropped-closed", { via });
      return;
    }
    const terminal = deps.isTerminal(row);
    trace("row-delivered", { via, terminal, row });
    deps.onRow(row);
    if (terminal) pausePoll();
    else resumePoll();
  };

  async function fetchNow() {
    if (closed) return;
    const seqAtStart = eventSeq;
    trace("fetch-start", { seqAtStart });
    let row: T | null;
    try {
      row = await deps.fetchRow();
      failures = 0;
      if (reported) {
        reported = false;
        if (!closed) deps.onRecover?.();
      }
    } catch (e) {
      trace("fetch-error", { error: String((e as Error)?.message ?? e) });
      failures += 1;
      if (!reported && failures >= (deps.reportAfter ?? 1)) {
        reported = true;
        deps.onError?.(e);
      }
      return;
    }
    if (closed || !row) {
      trace("fetch-empty", { closed, row });
      return;
    }
    if (eventSeq !== seqAtStart) {
      trace("fetch-discarded-stale", { seqAtStart, eventSeq, row });
      return;
    }
    handle(row, "fetch");
  }

  return {
    open() {
      trace("open");
      unsubscribe = deps.subscribe(
        (row) => {
          eventSeq += 1;
          trace("event-received", { eventSeq, row });
          handle(row, "event");
        },
        async () => {
          trace("subscribed");
          // The channel is live, so nothing from here on can be missed.
          if (deps.start && (deps.claimStart?.() ?? true)) {
            try {
              await deps.start();
            } catch (e) {
              trace("start-error", { error: String((e as Error)?.message ?? e) });
              deps.onStartError?.(e);
            }
          }
          await fetchNow();
        },
      );
      // Polling is the backstop, not the mechanism, and it starts at once: the
      // channel can fail to join at all.
      resumePoll();
    },
    refresh() {
      trace("refresh", { closed, polling: cancelPoll !== null });
      resumePoll();
      void fetchNow();
    },
    close() {
      trace("close");
      closed = true;
      pausePoll();
      unsubscribe?.();
      unsubscribe = null;
    },
  };
}

/**
 * Lets a job start once per thing watched, not once per component.
 *
 * Keyed rather than a plain flag for two opposite reasons. A flag that lives as
 * long as the component meant the second upload after a failed one watched its
 * new source and never started extracting it. And a key that survives a
 * re-mount of the same watch keeps React's double-invoked effects from starting
 * the job twice.
 */
export function createStartGate() {
  let last: string | null = null;
  return {
    claim(key: string): boolean {
      if (last === key) return false;
      last = key;
      return true;
    },
  };
}
