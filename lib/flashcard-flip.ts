/**
 * The card's turn, as a small state machine that knows nothing about React or CSS.
 *
 * Show answer turns the card over; the back turns it back. One card, two faces.
 * **The turn is presentation only.** It does not fetch, does not touch the session
 * queue, and does not count as a review: the only thing it ever tells the caller is
 * "the answer has now been shown" (`onReveal`), and only the first time, so five turns
 * back and forth change nothing outside the card.
 *
 * **Grading is impossible mid-turn.** `canRate` is true only when the back is facing
 * and the turn has landed, and `rate` refuses otherwise, so the rule holds even if a
 * button is somehow pressed: the guard is here, not only in a `disabled` attribute.
 */
export type Face = "front" | "back";
export type Flip = { face: Face; turning: boolean };

/** A turn takes about a third of a second; a cross-fade, under reduced motion, is shorter. */
export const FLIP_MS = 350;
export const FADE_MS = 150;

export const initialFlip = (face: Face = "front"): Flip => ({ face, turning: false });

/** Start a turn. A turn already under way is not interrupted or queued. */
export function flip(s: Flip): Flip {
  if (s.turning) return s;
  return { face: s.face === "front" ? "back" : "front", turning: true };
}

export function landed(s: Flip): Flip {
  return s.turning ? { ...s, turning: false } : s;
}

export function canRate(s: Flip): boolean {
  return s.face === "back" && !s.turning;
}

export type FlipController<R> = {
  getSnapshot: () => Flip;
  subscribe: (fn: () => void) => () => void;
  flip: () => void;
  /** True when the rating was passed on, false when it was refused. */
  rate: (r: R) => boolean;
  setHandlers: (h: { onReveal?: () => void; onRate?: (r: R) => void }) => void;
  dispose: () => void;
};

export function createFlipController<R>(opts: {
  face: Face;
  /** Milliseconds a turn takes right now (it depends on the reader's motion setting). */
  duration: () => number;
  schedule: (fn: () => void, ms: number) => () => void;
  onReveal?: () => void;
  onRate?: (r: R) => void;
}): FlipController<R> {
  let state = initialFlip(opts.face);
  let revealed = opts.face === "back";
  let cancel: (() => void) | null = null;
  let handlers: { onReveal?: () => void; onRate?: (r: R) => void } = {
    onReveal: opts.onReveal,
    onRate: opts.onRate,
  };
  const listeners = new Set<() => void>();
  const emit = () => listeners.forEach((l) => l());

  return {
    getSnapshot: () => state,
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    flip() {
      const next = flip(state);
      if (next === state) return;
      state = next;
      if (next.face === "back" && !revealed) {
        revealed = true;
        handlers.onReveal?.();
      }
      cancel = opts.schedule(() => {
        cancel = null;
        state = landed(state);
        emit();
      }, opts.duration());
      emit();
    },
    rate(r) {
      if (!canRate(state)) return false;
      handlers.onRate?.(r);
      return true;
    },
    setHandlers(h) {
      handlers = h;
    },
    dispose() {
      cancel?.();
      cancel = null;
      listeners.clear();
    },
  };
}
