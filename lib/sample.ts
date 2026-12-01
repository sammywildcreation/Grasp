/**
 * The sample document (First run, 1 Dec 2026): "Measuring Social Impact: A Practical Guide", offered on Home to someone with NO sources at all.
 *
 * **THE RULING: the sample is a REAL source.** Not a demo mode, not a special case, not a canned result. "Show me" takes the visitor to the New source screen with `?sample=1`; that screen
 * fetches the PDF (a static file shipped with the app) and hands it to the SAME function every dropped file goes to (`handleFile` in `DocumentUpload`): the same `createUpload` (the row, made
 * the normal way), the same signed upload with its progress bar, the same held file and retry, the same orphan-row deletion, the same job start (`extract-document`), the same processing
 * screen, the same landing on the source. From the moment the row exists it is an ordinary source the person owns: they can generate from it, rename it and delete it, and deleting it removes
 * its file like any other. **Nothing about the row marks it as the sample**, and no screen, function or query knows there is one: that is what stops a second class of source.
 *
 * NO PRE-GENERATED OUTPUT: they press Generate and watch a real summary write itself, with real citations.
 *
 * WHEN IT APPEARS: while the person has no sources at all (the dashboard's Library snippet is empty). Delete everything and it is offered again. A failed or pending source is still a source.
 *
 * `SAMPLE_READY` says the PDF is in the repo. **A test fails unless the flag and the file agree**, so the offer can never ship pointing at a file that is not there (a dead tap), and the
 * file can never ship without the offer turned on by someone who meant to.
 */
export const SAMPLE_READY = false;

/** Where the shipped PDF is served from. The source markdown it was made from is kept at `content/sample/measuring-social-impact.md`, so the wording can be changed later. */
export const SAMPLE_PATH = "/sample/measuring-social-impact.pdf";
/** The name the browser gives the file. The row's title is this without its extension (`createUpload`), which is what the sidebar and the Library show. */
export const SAMPLE_FILE_NAME = "Measuring Social Impact: A Practical Guide.pdf";

export const SAMPLE_PARAM = "sample";
export const SAMPLE_VALUE = "1";
/** Where "Show me" goes. */
export const SAMPLE_HREF = `/upload?${SAMPLE_PARAM}=${SAMPLE_VALUE}`;

/** The offer's words: the frame's ("First run — sample nudge"), and one failure line that is mine. */
export const SAMPLE_COPY = {
  title: "First time here?",
  body: "Open a sample document and watch Grasp turn it into a quiz.",
  action: "Show me",
  /** If the sample cannot be fetched (offline, or a signed-out redirect that is not a PDF). Mine, flagged. */
  loadFailed: "Couldn't load the sample. Check your connection and try again.",
} as const;

/** The rule: no sources at all. */
export function shouldOfferSample(sourceCount: number, ready: boolean = SAMPLE_READY): boolean {
  return ready && sourceCount === 0;
}

/** Is `?sample=1` a request to start the sample. Anything else (including a stale link on an account that now has sources) is not. */
export function wantsSample(value: string | string[] | undefined, sourceCount: number, ready: boolean = SAMPLE_READY): boolean {
  return ready && value === SAMPLE_VALUE && sourceCount === 0;
}

/** Only a real PDF response is the sample: a session that ended answers a redirect to sign-in that still says 200 and is HTML. */
export function isPdfResponse(ok: boolean, contentType: string | null): boolean {
  return ok && /^application\/pdf\b/i.test(contentType ?? "");
}

/**
 * Fetches the shipped PDF and returns it as the File the browser hands to the ordinary upload (named so the row's title is the document's own). Throws if it is not really a PDF
 * (offline, a 404, or a signed-out redirect that answers 200 with HTML). The fetcher is injectable so this is tested without a network.
 */
export async function fetchSampleFile(fetcher: (url: string) => Promise<Response> = (u) => fetch(u)): Promise<File> {
  const res = await fetcher(SAMPLE_PATH);
  if (!isPdfResponse(res.ok, res.headers.get("content-type"))) throw new Error("not a pdf");
  return new File([await res.blob()], SAMPLE_FILE_NAME, { type: "application/pdf" });
}
