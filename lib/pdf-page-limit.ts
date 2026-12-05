/**
 * TEMPORARY: the longest PDF Grasp will take (5 Dec 2026, Sam). THIS COMES OUT WHEN THE EXTRACTION HANDOVER LANDS.
 *
 * Why it exists: an Edge Function worker gets 2 seconds of CPU, fixed and the same on every plan, and `extract-document` does its whole job in one worker. Past a
 * certain length it is killed mid-run, leaves the source on "processing", and the screen says it stopped four minutes later. Refusing the file at the picker says
 * so in the first second instead, before anything uploads.
 *
 * Why 60 (measured 5 Dec 2026 on real books, CPU time of the whole path: text, font weight, layout): 7.6 to 15.8 ms a page, the high end being dense prose (about
 * 2,900 characters a page). At the dense end 2 s is reached at about 126 pages on a fast Mac; the rule is at least 50% headroom, because Supabase's hardware is not that
 * Mac and the download, the outline and the database write come on top: 1 s / 15.8 ms = 63, rounded down. Ordinary documents (7 to 10 ms a page) would fit about 100 to 130
 * and are refused at this number too; that is the price of one number for every density. Change this one constant, nowhere else.
 */
export const TEMPORARY_MAX_PDF_PAGES = 60;

/** Whether a PDF of this many pages is over the temporary limit. */
export function overPageLimit(pages: number | null | undefined): boolean {
  return typeof pages === "number" && Number.isFinite(pages) && pages > TEMPORARY_MAX_PDF_PAGES;
}

/** The refusal. It states the two real numbers and invents no cause. Sam's words (5 Dec 2026); no retry, because there is nothing to retry. */
export function tooManyPagesMessage(pages: number): string {
  return `This document is too long for Grasp at the moment — it has ${pages} pages and we can handle about ${TEMPORARY_MAX_PDF_PAGES}. We're working on it.`;
}
