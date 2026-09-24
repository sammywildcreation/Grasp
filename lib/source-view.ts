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
