/**
 * Wiring a media element's events to the player's state (10 Nov 2026).
 *
 * WHY THIS IS A FUNCTION AND NOT AN EFFECT IN THE COMPONENT. The player used to attach its listeners in a mount-only effect (`[]`) that read
 * `audio.current`, and the `<audio>` element was only rendered once a URL existed. An audio source whose listening copy finished uploading
 * while its page was open (the URL arrives, the page is refreshed in place, the component is KEPT) mounted the element AFTER that effect had run
 * and found nothing: the effect never ran again, so the position, the play button and the length stayed frozen until a reload. The wiring now
 * belongs to the ELEMENT, not to the component's mount: it is bound by a callback ref at the moment the element is attached and undone when
 * it goes, so an element that appears late is wired the instant it appears, and one that is replaced is rewired.
 *
 * It also reads the element's CURRENT state once on binding, because an element that appears late may already have loaded its metadata or
 * started playing, and an event that has already fired is not fired again.
 */
export type MediaEventTarget = Pick<EventTarget, "addEventListener" | "removeEventListener"> & {
  readonly paused: boolean;
  readonly readyState: number;
};

export type MediaHandlers = {
  onTime: () => void;
  onMeta: () => void;
  onPlay: () => void;
  onPause: () => void;
};

/** HAVE_METADATA: the element knows its length. */
const HAVE_METADATA = 1;

export function bindMediaEvents(el: MediaEventTarget, h: MediaHandlers): () => void {
  el.addEventListener("timeupdate", h.onTime);
  el.addEventListener("loadedmetadata", h.onMeta);
  el.addEventListener("play", h.onPlay);
  el.addEventListener("pause", h.onPause);
  el.addEventListener("ended", h.onPause);
  // What has already happened is not announced again: catch up on it.
  if (el.readyState >= HAVE_METADATA) h.onMeta();
  h.onTime();
  if (el.paused) h.onPause();
  else h.onPlay();
  return () => {
    el.removeEventListener("timeupdate", h.onTime);
    el.removeEventListener("loadedmetadata", h.onMeta);
    el.removeEventListener("play", h.onPlay);
    el.removeEventListener("pause", h.onPause);
    el.removeEventListener("ended", h.onPause);
  };
}

/** How long a tap keeps a video's controls up, on touch (there is no hover to keep them). Untuned; the same order as a video player's own. */
export const TOUCH_CONTROLS_MS = 3000;

/**
 * Whether a video's overlay controls are showing. Pure, so the rule is tested and not only seen.
 *
 * Shown: while the pointer is over the picture, while anything in it has focus (the keyboard, and the open menu), for a few seconds after a tap on touch,
 * and WHILE THE VIDEO IS NOT PLAYING. The last one is the one departure from "fade when it leaves" and is flagged: a paused or never-started video with
 * its controls gone is a still image with nothing to press, and on touch there is no pointer to bring them back, only a tap.
 */
export const controlsShown = (s: { hovered: boolean; focusedIn: boolean; touchShown: boolean; playing: boolean; menuOpen?: boolean }): boolean =>
  s.hovered || s.focusedIn || s.touchShown || Boolean(s.menuOpen) || !s.playing;

/**
 * Does this focus event count as the KEYBOARD being in the player? Only `:focus-visible` does. A mouse click on Play leaves focus on the button, and if
 * that held the controls up they would never fade after a click, which is the whole of the mouse's use of them. Pure over the element's own answer.
 */
export const keyboardFocus = (el: { matches: (selector: string) => boolean }): boolean => {
  try {
    return el.matches(":focus-visible");
  } catch {
    return true; // an engine without :focus-visible cannot say, and a keyboard user must never lose the controls
  }
};
