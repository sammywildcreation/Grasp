/**
 * The link box (14 Nov 2026): the words and the small decisions of the row on Home and the fourth New source tab, apart from the component so each can be tested with plain values.
 * The reasons a link cannot be added, and their sentences, are `LINK_REASON_COPY` in the shared module (the function stores the same words when an add fails).
 *
 * FRAMES: `Home dashboard link detected` and `Link failed — cannot fetch`. SAM'S verbatim: "Couldn't reach this link" (see `link-copy.ts` for why his second sentence is not used
 * as written), the buttons "Add as source" and "Try again". MINE, flagged: everything marked so below.
 */
import { LINK_REASON_COPY, type LinkReason } from "../supabase/functions/_shared/link-copy";

export type LinkPreview = { url: string; title: string; host: string; kind: "article" | "web page"; image: string | null; words: number };

/** A reason of the screen's own: the check itself could not be made (not the link's fault, and not blamed on it). */
export type LinkFailure = LinkReason | "service";

export type LinkBoxState =
  | { s: "idle" }
  | { s: "checking"; url: string }
  | { s: "preview"; url: string; preview: LinkPreview }
  | { s: "adding"; url: string; preview: LinkPreview }
  | { s: "failed"; url: string; reason: LinkFailure };

export const LINK_COPY = {
  /** The row's placeholder: the words the disabled row on Home already carried. */
  placeholder: "Paste a link",
  /** The field's accessible name. MINE: a field with no name is unlabelled. */
  fieldLabel: "Link to a web page",
  submit: "Check this link", // MINE: the accessible name of the round arrow
  add: "Add as source", // the frame's
  retry: "Try again", // the frame's
  dismiss: "Clear this link", // MINE: the accessible name of the cross
  checking: "Looking at this page…", // MINE
  adding: "Reading this page…", // MINE
  /** The fourth New source tab's own words. MINE: no frame draws the tab. */
  tabHeading: "Paste a link",
  tabLine: "A web page or an article. Grasp reads its text.",
  /** The check itself could not run. MINE. */
  service: { title: "Couldn't check this link", body: "Something went wrong on our side. Try again in a moment." },
} as const;

export function failureCopy(reason: LinkFailure): { title: string; body: string } {
  return reason === "service" ? LINK_COPY.service : LINK_REASON_COPY[reason];
}

/** "en.wikipedia.org · 1,240 words · article": the frame's `host · length · type`, with a measured length and a type the page declares. */
export function linkMeta(p: LinkPreview): string {
  return `${p.host} · ${p.words.toLocaleString("en-US")} ${p.words === 1 ? "word" : "words"} · ${p.kind}`;
}

/** What `sources.error_code` says after a failed add, as a reason the screen can show; anything else is a plain failure. */
export function reasonFromErrorCode(code: string | null | undefined): LinkFailure {
  const m = /^link_(invalid|not_public|unreachable|unreadable|too_little)$/.exec(code ?? "");
  return m ? (m[1] as LinkReason) : "service";
}

/* ------------------------------------------------------------------- the small decisions of the stateful box, apart from React so each is tested */

/** A check or a read is under way: the field and the arrow are off, so a second press cannot start a second fetch. */
export const isBusy = (state: LinkBoxState): boolean => state.s === "checking" || state.s === "adding";

/** The arrow works when something is typed and nothing is under way. */
export const canSubmit = (state: LinkBoxState, value: string): boolean => !isBusy(state) && value.trim().length > 0;

/** Typing after a result starts over: a preview, or a refusal, belongs to the address it was made for. */
export const afterTyping = (state: LinkBoxState): LinkBoxState => (state.s === "preview" || state.s === "failed" ? { s: "idle" } : state);

/** The source row is watched only while a page is being added and the row exists. */
export const shouldWatch = (state: LinkBoxState, sourceId: string | null): boolean => Boolean(sourceId) && state.s === "adding";

export type RowOutcome = { go: string } | { fail: LinkFailure } | null;

/** What a change to the source row means: ready takes the reader to the source, failed shows why (from the stored code), anything else waits. */
export function onSourceRow(row: { status: string; error_code: string | null }, sourceId: string | null): RowOutcome {
  if (row.status === "ready" && sourceId) return { go: `/sources/${sourceId}` };
  if (row.status === "failed") return { fail: reasonFromErrorCode(row.error_code) };
  return null;
}
