/**
 * The Document tab's "Paste text" (12 Nov 2026): what the screen says and when "Add text" is allowed, kept apart from the component so each
 * rule can be tested with plain values. The refusals themselves are `TEXT_REFUSALS` in the shared module, one wording for the browser, the
 * server action and the function.
 */
import { checkText, refusalFor } from "../supabase/functions/_shared/text-parts";
import { shortDate } from "./generation-setup";

export const PASTE_COPY = {
  /** Sam's, verbatim (the frame `Document upload — paste text`). */
  placeholder: "Paste or type your text here — notes, an article, a transcript.",
  /** The frame's pills and button. */
  pillFile: "Upload file",
  pillPaste: "Paste text",
  add: "Add text",
  /** The box's accessible name. MINE, flagged: the frame draws no label, and a textarea with no name is unlabelled. */
  boxLabel: "Text to add",
};

export type PasteLine = { tone: "error" | "hint"; text: string } | null;

export type PasteState = {
  /** The text Grasp would add, tidied, or null when it cannot be added. */
  text: string | null;
  canAdd: boolean;
  /** What to say under the box. Nothing for an empty box. An over-long paste is an error (it is why the button is off); a short one is a hint. */
  line: PasteLine;
};

export function pasteState(raw: string): PasteState {
  if (raw.trim().length === 0) return { text: null, canAdd: false, line: null };
  const checked = checkText(raw);
  if (checked.ok) return { text: checked.text, canAdd: true, line: null };
  return {
    text: null,
    canAdd: false,
    line: { tone: checked.reason === "too_long" ? "error" : "hint", text: refusalFor(checked.reason) },
  };
}

/**
 * The name a pasted source has until Grasp has read it and given it a better one, and the name it keeps if there is nothing to go on (a few
 * words have no subject). HONEST: it says what the thing is and when it was added, and claims nothing about its content.
 * MINE, flagged: "Pasted text · 12 Nov". The date is the reader's own calendar.
 */
export function fallbackTitle(now: Date): string {
  return `Pasted text · ${shortDate(now)}`;
}
