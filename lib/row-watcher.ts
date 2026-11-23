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
 *   6. A row that WAS there and is now empty is a failed read too (22 Nov 2026).
 *      A session that is simply gone makes row-level security return no row, not an
 *      error, so the watcher used to ignore it and the screen froze on its last
 *      working message: the same silence rule 5 closed, by another door. It is
 *      counted in the same streak and reported the same way, with the reason as
 *      far as it can be known (`RowGoneError.kind`). A row that was NEVER seen is
 *      not gone: a screen watching for a job that has not been created yet sees
 *      nothing, correctly.
 */

/**
 * Why a row that was there is no longer readable, as far as the watcher can tell.
 *
 * - `deleted`: a DELETE event for this very row arrived. Certain.
 * - `session`: the check after an empty read found no usable session. The row is very likely still there; the reader can no
 *   longer see it.
 * - `missing`: the session is fine and the row is not. Almost surely deleted (the source was deleted in another tab), but not
 *   proved, because no event said so.
 * - `unknown`: the check itself could not answer (usually the network). The safer reading is applied: it is reported like the rest.
 *
 * All four are REPORTED. Nothing here decides the words a screen shows; today every screen uses the one existing notice.
 */
export type RowGoneKind = "deleted" | "session" | "missing" | "unknown";

export class RowGoneError extends Error {
  readonly kind: RowGoneKind;
  constructor(kind: RowGoneKind) {
    super(`the row is no longer readable (${kind})`);
    this.name = "RowGoneError";
    this.kind = kind;
  }
}

/**
 * Turns the answer of "is there still a session?" into a kind. `error` is what the auth check returned, `user` whether it found
 * someone. A refusal that says there is no session (or 401 / 403) is a dead session; any other failure is that the check could not run.
 */
export function classifyAuthCheck(result: { user: unknown; error: { name?: string; status?: number; message?: string } | null }): Exclude<RowGoneKind, "deleted"> {
  const { user, error } = result;
  if (error) {
    const dead =
      error.name === "AuthSessionMissingError" || error.status === 401 || error.status === 403 || /session|jwt|token/i.test(error.message ?? "");
    return dead ? "session" : "unknown";
  }
  return user ? "missing" : "session";
}
/**
 * PostgREST's own codes for a JWT it refused (23 Nov 2026). From its error reference (docs.postgrest.org, "Errors", the JWT group): `PGRST301`, HTTP 401,
 * "Provided JWT couldn't be decoded or it is invalid", and `PGRST303`, HTTP 401, "JWT claims validation or parsing failed", which is where the time claims
 * (`exp`, `iat`, `nbf`) are checked. So an EXPIRED token arrives as `PGRST303`. **What the docs do not give: the word "expired" or an example body**, and a
 * response could not be obtained to confirm (a token with a valid signature and a past `exp` cannot be minted without the project's key), so this
 * maps on the documented CODE and never on message text. Either code means the token was not accepted: the person has to sign in again.
 */
export const JWT_REJECTED_CODES = ["PGRST301", "PGRST303"] as const;

/** Whether a failed read is PostgREST refusing the session's token (the error object supabase-js hands back carries `code`). */
export function isJwtRejected(error: unknown): boolean {
  const code = (error as { code?: unknown } | null | undefined)?.code;
  return typeof code === "string" && (JWT_REJECTED_CODES as readonly string[]).includes(code);
}

export type RowWatcherDeps<T> = {
  /** The catch-up and poll read. Throws if the read failed. */
  fetchRow: () => Promise<T | null>;
  /**
   * Opens the channel. `onRow` receives every change; `onSubscribed` is called
   * once the channel is live. Returns the function that closes it.
   */
  subscribe: (onRow: (row: T) => void, onSubscribed: () => void, onDeleted?: () => void) => () => void;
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
  /**
   * Asked once, when a row that was seen has read empty `reportAfter` times in a row, to say why (see `RowGoneKind`). Without it
   * the reason is `unknown`. It must not throw; if it does the reason is `unknown`.
   */
  whyGone?: () => Promise<Exclude<RowGoneKind, "deleted">>;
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
  /** Whether a row has ever been delivered, by an event or a read: "gone" only means something for a row that was there. */
  let seen = false;
  /** Set while the report in force is a row-gone one, so a row arriving again can take it down. */
  let goneReported = false;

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
    seen = true;
    if (goneReported) {
      // The row is readable again (re-created, or the session came back): the message that said it was not goes.
      goneReported = false;
      reported = false;
      failures = 0;
      deps.onRecover?.();
    }
    deps.onRow(row);
    if (terminal) pausePoll();
    else resumePoll();
  };

  /** Counts one failed read, and tells the caller when the streak is long enough. Never throws. */
  async function failed(error: unknown, gone: boolean) {
    failures += 1;
    if (reported || failures < (deps.reportAfter ?? 1)) return;
    reported = true;
    if (!gone) {
      deps.onError?.(error);
      return;
    }
    let kind: Exclude<RowGoneKind, "deleted"> = "unknown";
    try {
      kind = (await deps.whyGone?.()) ?? "unknown";
    } catch {
      kind = "unknown";
    }
    // The row came back, or the watcher closed, while the reason was being worked out.
    if (closed || !reported) return;
    goneReported = true;
    deps.onError?.(new RowGoneError(kind));
  }

  async function fetchNow() {
    if (closed) return;
    const seqAtStart = eventSeq;
    trace("fetch-start", { seqAtStart });
    let row: T | null;
    try {
      row = await deps.fetchRow();
    } catch (e) {
      trace("fetch-error", { error: String((e as Error)?.message ?? e) });
      await failed(e, false);
      return;
    }
    if (!closed && !row && seen && eventSeq === seqAtStart) {
      // It was here and now it is not, and no event has said otherwise meanwhile: a failed read, not a quiet success.
      trace("fetch-gone", { failures: failures + 1 });
      await failed(null, true);
      return;
    }
    failures = 0;
    if (reported && !goneReported) {
      reported = false;
      if (!closed) deps.onRecover?.();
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
        () => {
          // A DELETE for this very row (the caller has already checked it is this one). Definite, so no streak.
          eventSeq += 1;
          trace("event-deleted", { seen });
          if (closed || !seen || reported) return;
          reported = true;
          goneReported = true;
          pausePoll();
          deps.onError?.(new RowGoneError("deleted"));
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
