/**
 * Which view of a source the reader last chose: the rendered Document or the
 * extracted Text. Default is Document.
 *
 * This is a cookie rather than localStorage, and the difference matters. The
 * whole point of the Text view is that it does not cost a PDF download — for
 * an 18-page source that is megabytes against 32.7KB of text, on mobile data.
 * A choice the server cannot read until hydration is a choice made too late:
 * the first render would have to guess Document and start fetching the file
 * the reader did not ask for. A cookie is on the request, so the server knows
 * before it renders and the PDF is never fetched at all.
 *
 * The text itself always ships with the page either way. Withholding it would
 * save little and cost a Lagos-to-London round trip on every toggle.
 */
export type SourceView = "document" | "text";

export const SOURCE_VIEW_COOKIE = "grasp-source-view";

/** Fired when a page chip has taken the reader to a page. */
export const SOURCE_PAGE_EVENT = "grasp:source-page";

/**
 * Fired when an activity pill opens an activity.
 *
 * The desktop panel opens on History and you choose from it; the mobile
 * frames put the pills in the top bar and tapping Summary raises the sheet
 * with the summary already in it. One SummaryPanel serves both, so its view
 * cannot be decided by breakpoint — the pill says which view it wants, the
 * same way a page chip says the sheet should drop.
 */
export const SOURCE_ACTIVITY_EVENT = "grasp:source-activity";

/**
 * Fired when the set of activities that exist for this source changes.
 *
 * The pills tell a phone reader what they can open. They also have to tell
 * them what is already there: three identical pills cannot say whether a
 * summary is waiting or whether tapping would start one, which is the question
 * the Library row's chips answer on every other screen.
 *
 * The server knows the answer on arrival and the panel knows it after that, so
 * the panel announces changes rather than the pills re-querying. Detail is
 * `{ made: string[] }`.
 */
export const SOURCE_MADE_EVENT = "grasp:source-made";

export const sourceViewOptions: { value: SourceView; label: string }[] = [
  { value: "document", label: "Document" },
  { value: "text", label: "Text" },
];

/** Anything unrecognised, including no cookie at all, is Document. */
export function parseSourceView(value: string | undefined): SourceView {
  return value === "text" ? "text" : "document";
}

/**
 * Written from the client so toggling costs nothing. Read on the server on the
 * next load. A year, because this is a reading preference, not a session.
 */
export function rememberSourceView(view: SourceView) {
  const secure = location.protocol === "https:" ? "; secure" : "";
  document.cookie =
    `${SOURCE_VIEW_COOKIE}=${view}; path=/; max-age=31536000; samesite=lax` +
    secure;
}

/**
 * The id a page carries in each view.
 *
 * Two schemes rather than one, because both views can be in the DOM at the
 * same time: once the PDF has loaded, SourceBody hides it rather than
 * unmounting it so a toggle does not re-download it. One shared id would be a
 * duplicate id, and `getElementById` would answer with whichever came first —
 * possibly the hidden one.
 */
export function sourcePageId(view: SourceView, page: number) {
  return view === "document" ? `pdf-page-${page}` : `text-page-${page}`;
}

/**
 * Take the reader to a cited page, in whichever view they are reading.
 *
 * This is what makes the page chip an argument rather than a label: the claim
 * says page 7, and one click puts page 7 in front of you to check it against.
 *
 * Returns false when the page is not on screen to scroll to — the commonest
 * case being a chip clicked in the second or two before the PDF has finished
 * loading, when no page elements exist yet.
 */
export function scrollToSourcePage(page: number) {
  const candidates = [
    document.getElementById(sourcePageId("document", page)),
    document.getElementById(sourcePageId("text", page)),
  ];

  // offsetParent is null inside a display:none subtree, which is exactly how
  // the inactive view is held, so this picks the one actually being read.
  const target = candidates.find((el) => el && el.offsetParent !== null);
  if (!target) return false;

  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  target.scrollIntoView({
    behavior: reduced ? "auto" : "smooth",
    block: "start",
  });

  // On a phone the summary is a sheet sitting over the document, so scrolling
  // the page into view is useless while the sheet covers it. The sheet listens
  // for this and drops to half height. An event rather than a prop because the
  // chip is inside the summary and the sheet is its grandparent's sibling —
  // threading a callback through SummaryPanel to reach it would couple the two
  // for one interaction.
  window.dispatchEvent(
    new CustomEvent(SOURCE_PAGE_EVENT, { detail: { page } }),
  );
  return true;
}
