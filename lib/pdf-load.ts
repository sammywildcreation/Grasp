/**
 * What the Document view says when the PDF does not load completely (23 Nov 2026, Sam's rulings; frame "Document — half loaded", light `5624:8520`,
 * dark `5644:12806`).
 *
 * THE COUNT is "pages you can open": how many pages the viewer measured before the load stopped, out of the file's page count. It is not bytes and not
 * a percentage; it is the number a reader cares about at that moment, and the code really has it.
 *
 * THE BODY SAYS WHAT IS TRUE. The frame said quiz and flashcards would only cover what you can see. They do not: the tools read the text extracted from
 * the WHOLE file at upload, so the sentence is replaced by the fact. "The connection dropped" is said only when the failure looks like a connection
 * (`isConnectionError`); a page that fails for another reason gets the second sentence alone, which is true either way.
 *
 * A load that gets NOTHING is a different notice: a heading and Try again, no body (the link screen's shape), and the raw error goes to the console.
 */
export const PDF_LOAD_COPY = {
  loadRest: "Load the rest",
  tryAgain: "Try again",
  failedTitle: "The PDF could not be rendered",
  /** The sentence that is true whatever stopped the load. */
  toolsStillWork: "Summary, quiz and flashcards still cover the whole document.",
  dropped: "The connection dropped while the rest was downloading.",
} as const;

export function partialTitle(opened: number, total: number): string {
  return `Only ${opened} of ${total} pages loaded`;
}

export function partialBody(connection: boolean): string {
  return connection ? `${PDF_LOAD_COPY.dropped} ${PDF_LOAD_COPY.toolsStillWork}` : PDF_LOAD_COPY.toolsStillWork;
}

/**
 * Whether a failed PDF load looks like the connection. pdf.js reports a network failure as an `UnexpectedResponseException` with status 0 or a fetch
 * `TypeError`; a browser that says it is offline is the clearest sign of all. Anything else (a page that will not parse) is not claimed to be the network.
 * UNPROVED against a real mid-download drop: it is the documented shape of pdf.js's own errors, not an observation.
 */
export function isConnectionError(error: unknown, online: boolean | undefined): boolean {
  if (online === false) return true;
  if (error instanceof TypeError) return true;
  const e = error as { name?: unknown; status?: unknown; message?: unknown } | null | undefined;
  if (e?.name === "UnexpectedResponseException" && (e.status === 0 || e.status === undefined)) return true;
  if (e?.name === "NetworkError") return true;
  return typeof e?.message === "string" && /failed to fetch|network|load failed|fetch failed/i.test(e.message);
}

/** What the view shows for a finished load: the pages it can open, or the notice that goes with them. */
export type PdfView =
  | { kind: "complete" }
  | { kind: "partial"; opened: number; total: number; connection: boolean }
  | { kind: "failed" };

export function viewOf(result: { failed: boolean; opened: number; total: number; connection: boolean }): PdfView {
  if (!result.failed) return { kind: "complete" };
  if (result.opened === 0 || result.total === 0) return { kind: "failed" };
  return { kind: "partial", opened: result.opened, total: result.total, connection: result.connection };
}
