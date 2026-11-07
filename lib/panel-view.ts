import type { Feature } from "@/components/FeatureIcon";
import { thingOf, type MediaNoun } from "./source-noun";

/**
 * What the source panel shows, and what its header says. From PANEL-UI.md and the
 * Flashcards / Summary sections of the Figma file (7 Oct 2026).
 *
 * Three levels. **welcome** is what a source opens on. A chip always opens that
 * tool's **home** (the blob, the headline, Get Started), never a finished result.
 * **history** is the file's list of what was made, reached only from a tool home's
 * history row, with the chips switching which tool's history shows, in place.
 *
 * A finished result (a summary, a quiz, a deck) is a tool screen. It is reached from
 * the history row, not by a chip.
 */
export type PanelTool = Feature;

export type PanelView =
  | "welcome"
  | "history"
  | "summary-home"
  | "summary"
  | "quiz"
  | "flashcards";

const TOOL_NAME: Record<PanelTool, string> = {
  quiz: "Quiz",
  flashcards: "Flashcards",
  summary: "Summary",
};

/**
 * The source half of the header: what was picked on the new-source screen, which
 * never changes. A recording is "Record" whether or not its transcript is on screen.
 *
 * "Link" is not drawn (the frames have the three tabs only); a linked page is read as
 * text, so it is named for what it is until Sam says otherwise.
 */
export function sourceTypeLabel(kind: string): string {
  switch (kind) {
    case "audio":
    case "video":
      return "Audio/Video";
    case "recording":
      return "Record";
    case "link":
      return "Link";
    default:
      return "Document";
  }
}

/** The tool a view belongs to, or null for welcome and history. */
export function toolOfView(view: PanelView): PanelTool | null {
  if (view === "quiz") return "quiz";
  if (view === "flashcards") return "flashcards";
  if (view === "summary" || view === "summary-home") return "summary";
  return null;
}

/** `<tool> · <source type>`, or just the source type before a tool is picked. */
export function panelTitle(view: PanelView, kind: string): string {
  const source = sourceTypeLabel(kind);
  if (view === "welcome") return source;
  if (view === "history") return `History · ${source}`;
  return `${TOOL_NAME[toolOfView(view) as PanelTool]} · ${source}`;
}

/** What a tool's history screen says under "History". The sentence follows the chip. */
export function historySubtitle(tool: PanelTool, media: MediaNoun | null = null): string {
  const noun = tool === "summary" ? "summary" : tool === "quiz" ? "quiz" : "flashcards";
  const thing = thingOf(media);
  // Only the latest quiz and summary is kept. Flashcards persist and accumulate, so
  // "Making a new one replaces the last" would be untrue of them.
  return tool === "flashcards"
    ? `This is the ${noun} made from this ${thing}.`
    : `This is the ${noun} made from this ${thing}. Making a new one replaces the last.`;
}
