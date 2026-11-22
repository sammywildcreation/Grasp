import { fileIsReadable, storageVerdict, thrownCause, ticketVerdict, type Failure } from "./upload-failure";

/**
 * Getting a file to storage, and what to do about each way it can fail (22 Nov 2026, Sam's rulings). The screen holds a `Transfer` so that Try again
 * retries the UPLOAD ITSELF with the same row and the same token and never goes back to the picker, and so that a row whose file never arrived is
 * deleted. All of that is decided here, with its dependencies passed in, so it can be tested without a browser, a session or a network.
 *
 * `ticket` is set once the server has made the row; `fileUp` once storage has the bytes; `failed` while the last attempt ended in a failure.
 */
export type Transfer<T extends { sourceId: string }> = {
  ticket: T | null;
  fileUp: boolean;
  failed: boolean;
};

export type TransferDeps = {
  /** Whether the browser can still read the file (`fileIsReadable`). */
  readable: (blob: Blob) => Promise<boolean>;
  /** `navigator.onLine`: `false` is certain, `true` proves nothing. */
  online: () => boolean | undefined;
  /** The file will not be retried: delete the row (and keep trying until it is gone, `lib/orphan-rows.ts`). */
  drop: (sourceId: string) => void;
};

export const browserDeps = (drop: (sourceId: string) => void): TransferDeps => ({
  readable: fileIsReadable,
  online: () => (typeof navigator === "undefined" ? undefined : navigator.onLine),
  drop,
});

export type TransferOutcome =
  | { kind: "uploaded" }
  /** Over the limit: the red line under the picker, never a screen. */
  | { kind: "too_large" }
  /** A sentence we own, said under the picker. */
  | { kind: "inline"; message: string }
  /** A failure screen. `raw` is for the console, never the screen. */
  | { kind: "failure"; failure: Failure; raw?: unknown };

export type TransferStep<T extends { sourceId: string }> = {
  /** Ask the server for the row and the signed upload. Only called when no ticket is held. */
  makeTicket: () => Promise<{ ok: true; ticket: T } | { ok: false; error: string }>;
  /** Send the bytes with the held ticket. Resolves with storage's error, or null. */
  send: (ticket: T) => Promise<{ error: unknown }>;
  /** What is being sent (read back to tell a lost connection from a file that moved). */
  blob: Blob;
  /** The size that is over our limit for this kind, or Infinity when there is none (audio and video are squeezed first). */
  limit: number;
};

/** Forget the held ticket and delete its row. */
function dropHeld<T extends { sourceId: string }>(t: Transfer<T>, deps: TransferDeps) {
  const id = t.ticket?.sourceId;
  t.ticket = null;
  if (id) deps.drop(id);
}

export function abandon<T extends { sourceId: string }>(t: Transfer<T>, deps: TransferDeps) {
  if (!t.fileUp) dropHeld(t, deps);
}

function failure<T extends { sourceId: string }>(t: Transfer<T>, f: Failure, raw?: unknown): TransferOutcome {
  t.failed = true;
  return { kind: "failure", failure: f, raw };
}

export async function transfer<T extends { sourceId: string }>(t: Transfer<T>, step: TransferStep<T>, deps: TransferDeps): Promise<TransferOutcome> {
  t.failed = false;
  try {
    if (!t.ticket) {
      const made = await step.makeTicket();
      if (!made.ok) {
        const v = ticketVerdict(made.error);
        if (v.kind === "too_large" && Number.isFinite(step.limit)) return { kind: "too_large" };
        if (v.kind === "inline") return { kind: "inline", message: v.message };
        return failure(t, { cause: v.kind === "failure" ? v.cause : "other" }, made.error);
      }
      t.ticket = made.ticket;
    }
    const { error } = await step.send(t.ticket);
    if (error) {
      const verdict = storageVerdict(error, step.blob.size > step.limit);
      if (verdict.kind === "too_large") {
        dropHeld(t, deps);
        return { kind: "too_large" };
      }
      if (verdict.cause === "connection" && !(await deps.readable(step.blob))) {
        // The "connection" error was the browser failing to read the file (renamed, moved or changed): there is nothing to retry.
        dropHeld(t, deps);
        return failure(t, { cause: "unreadable" }, error);
      }
      if (verdict.cause === "refused") dropHeld(t, deps);
      return failure(t, { cause: verdict.cause }, error);
    }
    t.fileUp = true;
    return { kind: "uploaded" };
  } catch (e) {
    return failure(t, { cause: thrownCause(e, deps.online()) }, e);
  }
}
