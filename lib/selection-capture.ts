/**
 * The selection, held for the phone's toolbar button.
 *
 * On a phone the OS draws its own menu (Copy, Web search, Share) over a selection, exactly
 * where Grasp's floating "Read from here" sat, so the control moves to the bottom bar. A
 * tap on that bar is a touch outside the selection, and a phone may collapse the selection
 * before the click handler runs: read at click time, the selection would be gone and the
 * button would read from nothing.
 *
 * So the selection is placed (into spoken-text offsets, by the existing `targetOf`) WHILE it
 * is still a selection, and held here. The press itself is protected: between the button
 * being touched and the press ending, a collapse is not allowed to clear what was held. A
 * collapse with no press on the button is the reader clearing it on purpose, and does clear it,
 * which is what returns the button to its normal state.
 *
 * Pure: no DOM, no timers. The component owns the events and the delay.
 */

/** Offsets in `spokenText(pages)`, the same ones `webSpeaker.speak` takes. */
export type CapturedTarget = { from: number; to: number };

export type CaptureState = { target: CapturedTarget | null };

export const EMPTY_CAPTURE: CaptureState = { target: null };

export function createSelectionCapture() {
  let state: CaptureState = EMPTY_CAPTURE;
  let pressing = false;
  // Who published the held selection. More than one reader can be mounted (the style guide
  // mounts several); one that never held it must not be able to clear it by finding nothing.
  let owner: unknown = undefined;
  const listeners = new Set<() => void>();

  const set = (target: CapturedTarget | null) => {
    if (state.target === target) return;
    if (
      state.target &&
      target &&
      state.target.from === target.from &&
      state.target.to === target.to
    ) {
      return;
    }
    // A new object only when something changed, so subscribers re-render on a change and not
    // on every selectionchange.
    state = target ? { target } : EMPTY_CAPTURE;
    listeners.forEach((l) => l());
  };

  return {
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getState: () => state,

    /**
     * The selection was placed in the document. `null` means it could not be, or is gone.
     * `from` names the reader publishing, so a different reader's "nothing here" is ignored.
     */
    publish(target: CapturedTarget | null, from?: unknown) {
      // A settle that finds nothing while the button is being pressed is the collapse the
      // press caused, not the reader clearing the selection.
      if (target === null && pressing) return;
      if (target === null && owner !== undefined && from !== owner) return;
      if (target !== null) owner = from;
      set(target);
    },

    /** The selection collapsed. Clears it unless the button is being pressed. */
    collapsed() {
      if (pressing) return;
      set(null);
    },

    /** The button was touched: from here a collapse cannot clear the held selection. */
    pressStart() {
      pressing = true;
    },

    /**
     * The press is over (the caller waits long enough for the click to land first). If the
     * selection collapsed during the press and nothing took it, it is cleared now.
     */
    pressEnd(liveSelectionCollapsed: boolean) {
      pressing = false;
      if (liveSelectionCollapsed) set(null);
    },

    /** The click: hand over what was held and let go of it. */
    take(): CapturedTarget | null {
      const taken = state.target;
      set(null);
      return taken;
    },

    isPressing: () => pressing,
  };
}

/** The one store, shared by the menu that places a selection and the bar that reads it. */
export const selectionCapture = createSelectionCapture();
