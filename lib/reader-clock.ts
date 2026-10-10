/**
 * The reader's clock: their time zone, the instant, and their calendar date, kept current
 * WITHOUT a timer (Sam, 11 Oct 2026). A deck left open overnight must not keep yesterday's
 * badges (laptops stay open), so the snapshot is recomputed when the page becomes visible again
 * and when the window regains focus: the two moments a reader returns to a screen that may have
 * been asleep. Between those events nothing runs, and the snapshot object is stable (it only
 * changes identity when it is recomputed), which is what a store read by React needs.
 *
 * Everything outside is injected, so the sequence "mount, pass midnight, return to the tab" is
 * tested without a browser.
 */
export type ReaderClock = { tz: string; now: number; today: string };

type Target = { addEventListener(t: string, f: () => void): void; removeEventListener(t: string, f: () => void): void };

export function localDate(at: number, tz: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(at);
}

export function createReaderClock(opts: {
  tz: string;
  now: () => number;
  doc?: (Target & { visibilityState?: string }) | null;
  win?: Target | null;
}) {
  const read = (): ReaderClock => {
    const now = opts.now();
    return { tz: opts.tz, now, today: localDate(now, opts.tz) };
  };
  let snap = read();
  const listeners = new Set<() => void>();
  const refresh = () => {
    snap = read();
    listeners.forEach((l) => l());
  };
  const onVisible = () => {
    if (opts.doc?.visibilityState !== "hidden") refresh();
  };
  return {
    getSnapshot: () => snap,
    refresh,
    subscribe(fn: () => void) {
      if (listeners.size === 0) {
        opts.doc?.addEventListener("visibilitychange", onVisible);
        opts.win?.addEventListener("focus", refresh);
      }
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
        if (listeners.size === 0) {
          opts.doc?.removeEventListener("visibilitychange", onVisible);
          opts.win?.removeEventListener("focus", refresh);
        }
      };
    },
  };
}
