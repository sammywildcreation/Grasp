import { summaryStalled } from "./summary-copy";
import { authCopy } from "./auth/messages";
import { SQUEEZE_COPY } from "./squeeze";
import { DOCUMENT_UNSUPPORTED } from "./upload";

/**
 * Why an upload did not finish, and what the screen says about it (22 Nov 2026, Sam's rulings, from the frames "Upload failed — retry" and
 * "Upload rejected — too large").
 *
 * **The raw error never reaches the screen.** A browser's "Failed to fetch" or a database's own sentence is not something to show a person.
 * Every failure is sorted into one cause here, the screen is a function of the cause, and the raw text goes to the console.
 *
 * **The sentence never narrates the buttons** (Sam): it says what happened; "Try again" and "Choose another file" say what to do.
 *
 * Causes, and where each comes from:
 * - `connection`: the request never got an answer (a thrown fetch, or a storage error with no HTTP status). The file is still on the person's device.
 * - `refused`: storage answered and said no (400 and the rest). A second try would get the same answer, so there is no Try again.
 * - `too_large`: storage answered 413. Never a screen: the red line under the picker (`tooLargeMessage`), when the file is over OUR limit; see `storageVerdict`.
 * - `signed_out`: the session is dead (the action said "Not signed in.", or storage answered 401 or 403). The existing sign-in-again words.
 * - `unreadable`: the file could not be read from disk any more (renamed, moved, changed).
 * - `not_started`: the file is up and the job did not start. The row is real; Try again starts the job and uploads nothing.
 * - `link_not_started` (23 Nov 2026): the same moment for a LINK, which has no file. A heading and NO body: nothing is claimed about what was saved (Sam: "I don't know what a link holds at that point"). One button, Try again.
 * - `never_arrived` (23 Nov 2026): a stuck source whose file is NOT in storage, seen on the source page. The words are `connection`'s; there is nothing to retry, so the one button is Choose another file.
 * - `known`: the job ran and failed with one of OUR sentences (`KNOWN_FAILURE_CODES`), shown as it is. The same file would fail the same way: no Try again.
 * - `other`: anything else, including every job failure we do not own a sentence for. "Something went wrong on our side."
 */
export type FailureCause = "connection" | "refused" | "signed_out" | "unreadable" | "not_started" | "link_not_started" | "never_arrived" | "stopped" | "known" | "other";

export type Failure = { cause: FailureCause; /** Only for `known`: the sentence our own function wrote. */ sentence?: string };

export type FailureCopy = { title: string; body: string };

/** The words of Sam's table. Two causes borrow the sign-in-again screen's own words so the two cannot drift. */
export const FAILURE_COPY: Record<Exclude<FailureCause, "known" | "signed_out">, FailureCopy> & { signed_out: FailureCopy; knownTitle: string } = {
  connection: { title: "Upload didn't finish", body: "The connection dropped. Your file is untouched." },
  link_not_started: { title: "Grasp couldn't start reading it", body: "" },
  never_arrived: { title: "Upload didn't finish", body: "The connection dropped. Your file is untouched." },
  // A document whose extraction went silent for four minutes (5 Dec 2026): all that is known is that it stopped, so the words say that and name no cause.
  stopped: { title: "This stopped part-way", body: summaryStalled("reading", null) },
  refused: { title: "Grasp couldn't store that file", body: "That one was refused. Another file should work." },
  unreadable: { title: "That file has moved", body: "Grasp can't open it any more — it may have been renamed, moved or changed." },
  not_started: { title: "Grasp couldn't start reading it", body: "Your file is uploaded and safe." },
  other: { title: "Upload didn't finish", body: "Something went wrong on our side. Try again in a moment." },
  signed_out: { title: authCopy.sessionEnded.title, body: authCopy.sessionEnded.body },
  knownTitle: "Upload didn't finish",
};

export function failureCopy(failure: Failure): FailureCopy {
  if (failure.cause === "known") return { title: FAILURE_COPY.knownTitle, body: failure.sentence ?? FAILURE_COPY.other.body };
  return FAILURE_COPY[failure.cause];
}

export type FailureAction = "retry" | "choose" | "sign_in";

/** The buttons, in order. A retry is only offered where trying again can change the outcome. */
export function failureActions(cause: FailureCause): FailureAction[] {
  switch (cause) {
    case "connection":
    case "not_started":
    case "stopped":
    case "other":
      return ["retry", "choose"];
    case "signed_out":
      return ["sign_in"];
    case "link_not_started":
      return ["retry"];
    case "never_arrived":
    case "refused":
    case "unreadable":
    case "known":
      return ["choose"];
  }
}

export const FAILURE_BUTTONS = { retry: "Try again", choose: "Choose another file", sign_in: authCopy.sessionEnded.action } as const;

// --- what storage and the actions said, sorted --------------------------------------------------------------------------------

/** Storage-js returns `StorageApiError` (an HTTP answer, with `status`) or `StorageUnknownError` (the fetch itself failed: no `status`). */
function statusOf(error: unknown): number | null {
  const status = (error as { status?: unknown } | null)?.status;
  return typeof status === "number" ? status : null;
}

export type StorageVerdict =
  /** Over the limit: say so under the picker. Only when the file really is over OUR limit for its kind (see below). */
  | { kind: "too_large" }
  | { kind: "failure"; cause: "connection" | "refused" | "signed_out" };

/**
 * An error from `uploadToSignedUrl`. 413 is the size problem and gets the too-large words WITH THE REAL LIMIT, which we know only when the file is
 * over our own limit for its kind (`overOurLimit`). A 413 on a file inside our limit means storage has a stricter cap of its own that we cannot
 * name, and stating our 50 MB to someone holding a 40 MB file would be false, so that case is `refused`. 401 and 403 are a dead session.
 */
export function storageVerdict(error: unknown, overOurLimit: boolean): StorageVerdict {
  const status = statusOf(error);
  if (status === null) return { kind: "failure", cause: "connection" };
  if (status === 413) return overOurLimit ? { kind: "too_large" } : { kind: "failure", cause: "refused" };
  if (status === 401 || status === 403) return { kind: "failure", cause: "signed_out" };
  return { kind: "failure", cause: "refused" };
}

/** A server action that THREW (the request did not complete) or an error from anything else the screen awaited. */
export function thrownCause(error: unknown, online: boolean | undefined): "connection" | "other" {
  if (online === false) return "connection";
  if (error instanceof TypeError) return "connection";
  const text = error instanceof Error ? error.message : String(error);
  return /failed to fetch|network|load failed|fetch failed|networkerror/i.test(text) ? "connection" : "other";
}

const NOT_SIGNED_IN = "Not signed in.";

/** The sentences the upload actions answer with that the SCREEN may show inline, because they say something true and exact about the file. */
const INLINE_TICKET_SENTENCES: ReadonlySet<string> = new Set([
  "That file type isn't supported yet.",
  DOCUMENT_UNSUPPORTED,
  SQUEEZE_COPY.unreadable,
  SQUEEZE_COPY.tooLong,
  SQUEEZE_COPY.tooLongVideo,
]);

export type TicketVerdict =
  | { kind: "too_large" }
  | { kind: "inline"; message: string }
  | { kind: "failure"; cause: "signed_out" | "other" };

/** The `error` of a refused `createUpload` or friends: known sentences become what they are, "Not signed in." a dead session, the rest "other". */
export function ticketVerdict(message: string): TicketVerdict {
  if (message === NOT_SIGNED_IN) return { kind: "failure", cause: "signed_out" };
  if (/^That file is over \d+MB\.$/.test(message)) return { kind: "too_large" };
  if (INLINE_TICKET_SENTENCES.has(message)) return { kind: "inline", message };
  return { kind: "failure", cause: "other" };
}

/**
 * Job failure codes whose `error_message` is a sentence WE wrote for the reader (extract-document, ingest-text, transcribe-source, ingest-link). Anything
 * else (`download_failed`, `extract_failed`, `transcription_failed`, `no_api_key`, ...) can carry a parser's or a database's own text and is `other`.
 */
export const KNOWN_FAILURE_CODES: ReadonlySet<string> = new Set([
  "no_text_layer",
  "no_speech",
  "file_too_large",
  "docx_too_big",
  "docx_no_text",
  "docx_old_format",
  "not_docx",
  "text_not_text",
  "text_too_long",
  "text_too_short",
  "text_no_letters",
]);

export const isKnownFailureCode = (code: string | null | undefined): boolean =>
  typeof code === "string" && (KNOWN_FAILURE_CODES.has(code) || code.startsWith("link_"));

/** A source row that says `failed`. Shown as written only when it is one of our own sentences; otherwise it is `other`. */
export function jobFailure(code: string | null | undefined, message: string | null | undefined): Failure {
  if (isKnownFailureCode(code) && typeof message === "string" && message.trim().length > 0) return { cause: "known", sentence: message };
  return { cause: "other" };
}

// --- too large ----------------------------------------------------------------------------------------------------------------

const MIB = 1024 * 1024;

/** "78" for 78 MB; "50.4" when rounding would make a file over the limit read as the limit itself. */
export function megabytes(bytes: number, limitBytes: number): string {
  const mb = bytes / MIB;
  const whole = Math.round(mb);
  return whole <= Math.round(limitBytes / MIB) && bytes > limitBytes ? mb.toFixed(1) : String(whole);
}

/**
 * The red line under the picker (`Inline error — file too large`, light `5626:7058`): the frame's sentence with this file's name, its size and the limit
 * for its kind (a PDF 50, a Word file 20, a text file 5). Derived from the frame's, not new: only the numbers and the name move.
 */
export function tooLargeMessage(name: string, bytes: number, limitBytes: number): string {
  return `${name} is ${megabytes(bytes, limitBytes)} MB. The limit is ${Math.round(limitBytes / MIB)} MB — try a smaller file, or split it in two.`;
}

// --- the file on disk ---------------------------------------------------------------------------------------------------------

/**
 * Whether the browser can still read the file the person chose. A `File` is a reference to the file on disk, not a copy; if it was renamed, moved or
 * changed after it was chosen, reading it rejects (`NotFoundError` or `NotReadableError`). A byte is enough to find out and costs nothing.
 */
export async function fileIsReadable(file: Blob): Promise<boolean> {
  try {
    await file.slice(0, 1).arrayBuffer();
    return true;
  } catch {
    return false;
  }
}
