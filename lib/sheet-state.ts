/**
 * The phone bottom sheet that holds Quiz, Flashcards and Summary: three states and the
 * rules between them, as pure functions so they are tested without a browser.
 *
 *   closed     gone.
 *   expanded   the sheet, over a dim overlay that swallows every tap beneath it.
 *   minimised  a bar docked at the bottom. No overlay: the document is fully visible and
 *              scrollable. Nothing the sheet holds is discarded; it is only out of sight.
 *
 * It replaces the old closed / full / half. "Half" is gone: a citation chip now minimises,
 * which leaves the whole document to read instead of a strip of it.
 *
 * Desktop (the panel from 1280px) does not use any of this. The state still changes there
 * (a chip fires the same events), but nothing at xl reads it.
 */
export type SheetState = "closed" | "expanded" | "minimised";

/** The overlay exists only while the sheet is expanded. A minimised bar must never block the document. */
export const showsOverlay = (s: SheetState): boolean => s === "expanded";

/** The bar is shown only while minimised. */
export const showsBar = (s: SheetState): boolean => s === "minimised";

/** The sheet's own content is out of sight (but kept, with its scroll position) unless it is expanded. */
export const contentVisible = (s: SheetState): boolean => s === "expanded";

/** The activity chips mark the held tool while it is expanded or minimised, and nothing once closed. */
export const holdsATool = (s: SheetState): boolean => s !== "closed";

/**
 * A chip was pressed. Returns where the sheet goes and whether the chip also navigates its tool
 * to that tool's home.
 *
 *  - closed: opens onto the tool's home (as the pills always did).
 *  - minimised, the tool already held: it only comes back. It must restore the sheet where it
 *    was, so it does not navigate (navigating would reset the tool's screen).
 *  - minimised, a different tool: swaps to that tool, home, expanded. A deliberate choice.
 *  - expanded: the overlay stops a touch reaching the chips, so this is a keyboard or a script;
 *    it does nothing, because a press behind the sheet is what wiped the reader's place.
 */
export function pressChip(
  state: SheetState,
  heldAlready: boolean,
): { state: SheetState; navigate: boolean } {
  if (state === "expanded") return { state, navigate: false };
  if (state === "minimised" && heldAlready) return { state: "expanded", navigate: false };
  return { state: "expanded", navigate: true };
}

/** The chevron on the expanded sheet, the overlay, and Escape. It does not close. */
export const minimise = (s: SheetState): SheetState => (s === "expanded" ? "minimised" : s);

/** The chevron, or anywhere on the bar except its close control. */
export const expand = (s: SheetState): SheetState => (s === "minimised" ? "expanded" : s);

/**
 * The x. It lives on the minimised bar and nowhere else, so this does nothing from any other
 * state: there is no close control on the expanded header and none should be reachable.
 */
export const closeFromBar = (s: SheetState): SheetState => (s === "minimised" ? "closed" : s);

/** Dragging the sheet down, from either state, closes it. */
export const dragClose = (): SheetState => "closed";

/**
 * A citation chip (a page or a time range) took the reader somewhere. The sheet drops to the bar
 * so the document is the whole screen. Already minimised or closed: left as it is.
 */
export const citationTapped = (s: SheetState): SheetState => (s === "expanded" ? "minimised" : s);

/** Escape minimises an expanded sheet, as the overlay does. It never closes. */
export const escapePressed = minimise;

/** Past this far down a drag always closes. */
export const DRAG_CLOSE_PX = 96;
/** A short, fast flick closes too: at least this far, at least this fast (px per ms). */
export const FLICK_MIN_PX = 40;
export const FLICK_MIN_SPEED = 0.5;
/** Less movement than this is a tap, not a drag, and the click that follows is honoured. */
export const TAP_SLOP_PX = 8;

/** What a finished drag means. Only a downward drag counts; pulling up never opens or closes. */
export function dragOutcome(dy: number, ms: number): "close" | "snap-back" {
  if (dy >= DRAG_CLOSE_PX) return "close";
  if (dy >= FLICK_MIN_PX && ms > 0 && dy / ms >= FLICK_MIN_SPEED) return "close";
  return "snap-back";
}

/** True when the movement was big enough that the click which follows must be ignored. */
export const wasDrag = (dy: number): boolean => Math.abs(dy) > TAP_SLOP_PX;
