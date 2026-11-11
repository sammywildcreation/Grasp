/**
 * Asking before the reader leaves a page that holds something that cannot be made again (Record, 11 Nov 2026). The core, with no React and an injected
 * environment, so the rules are tested in node and not only seen in a browser. `use-leave-guard.ts` is the hook over it.
 *
 * THE GUARD IS FOR THE READER TRYING TO LEAVE, NEVER FOR GRASP'S OWN MOVES (Sam, 11 Nov 2026: "Stop means transcribe. No dialog, no choice."). The first build
 * broke that rule at the one moment it mattered. At Stop the recorder's guard ended and the upload screen's guard began; ending a guard took its history entry
 * back out with `history.back()`, and that `popstate` reached the NEW guard, which read it as the reader pressing Back and asked "Your recording is not saved
 * yet". Two things stop it now, and each is tested against the old behaviour:
 *   1. ONE GUARD, MANY HOLDERS. Whoever needs the guard acquires it; the page is guarded while anyone holds it. A hand-off (one holder releases in the same
 *      moment another acquires) never lets go of the guard, so nothing is pushed or removed and nothing is asked.
 *   2. ITS OWN HISTORY MOVES ARE NOT THE READER'S. When the guard takes its entry out it counts the `popstate` that will follow and ignores exactly that one.
 *
 * Three ways out exist and the browser covers only one:
 *   - closing the tab, reloading, typing an address: `beforeunload` (the browser's own prompt; its words cannot be set);
 *   - clicking a link inside the app: the router moves without unloading, so a capture-phase click listener asks first;
 *   - the Back button: a sentinel history entry is pushed when the guard turns on, so the first Back lands on the same page and is asked about; staying
 *     puts the sentinel back, leaving goes back for real.
 * WHAT IT CANNOT DO: a crash, the OS killing the tab, a sleeping laptop, power or network going, navigation by a script. Nothing here saves anything.
 */
export type GuardEnv = {
  win: Pick<Window, "addEventListener" | "removeEventListener">;
  doc: Pick<Document, "addEventListener" | "removeEventListener">;
  history: { state: unknown; pushState(state: unknown, title: string, url?: string): void; back(): void };
  location: { href: string; origin: string; pathname: string; search: string };
  confirm(message: string): boolean;
  /** Run `fn` after the current tick (a hand-off finishes within one). */
  defer(fn: () => void): void;
};

const SENTINEL = { graspLeaveGuard: true } as const;
const isSentinel = (state: unknown): boolean => Boolean(state && (state as { graspLeaveGuard?: boolean }).graspLeaveGuard);

export type LeaveGuard = {
  /** Hold the guard with `message`. Returns the release. The page is guarded for as long as anyone holds it. */
  acquire(message: string): () => void;
  /** For tests: is the guard installed, and how many holders. */
  state(): { installed: boolean; holders: number; pendingPops: number };
};

export function createLeaveGuard(env: GuardEnv): LeaveGuard {
  const holders = new Set<{ message: string }>();
  let installed = false;
  let leaving = false;
  let ignoredPops = 0;
  const message = () => [...holders].pop()?.message ?? "";

  const onBeforeUnload = (e: Event) => {
    if (leaving) return;
    e.preventDefault();
    (e as BeforeUnloadEvent).returnValue = "";
  };

  const onClick = (ev: Event) => {
    const e = ev as MouseEvent;
    if (leaving || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
    if (!a || (a.target && a.target !== "_self") || a.hasAttribute("download")) return;
    let url: URL;
    try {
      url = new URL(a.getAttribute("href") ?? "", env.location.href);
    } catch {
      return;
    }
    // Another site, or the same page: not an in-app move away from this one (an external link unloads the page and `beforeunload` asks).
    if (url.origin !== env.location.origin || url.pathname + url.search === env.location.pathname + env.location.search) return;
    if (!env.confirm(message())) {
      e.preventDefault();
      e.stopPropagation();
    } else {
      leaving = true;
    }
  };

  const onPopState = (ev: Event) => {
    // A move the guard made itself (taking its own entry out) is not the reader pressing Back.
    if (ignoredPops > 0) {
      ignoredPops--;
      return;
    }
    if (leaving) return;
    // Back from the sentinel lands here with the page's own state. Ask; on "stay" put the sentinel back so the next Back is asked about too.
    if (isSentinel((ev as PopStateEvent).state)) return;
    if (env.confirm(message())) {
      leaving = true;
      env.history.back();
    } else {
      env.history.pushState(SENTINEL, "", env.location.href);
    }
  };

  const install = () => {
    installed = true;
    env.history.pushState(SENTINEL, "", env.location.href);
    env.doc.addEventListener("click", onClick, true);
    env.win.addEventListener("beforeunload", onBeforeUnload);
    env.win.addEventListener("popstate", onPopState);
  };

  const uninstall = () => {
    installed = false;
    env.doc.removeEventListener("click", onClick, true);
    env.win.removeEventListener("beforeunload", onBeforeUnload);
    env.win.removeEventListener("popstate", onPopState);
    // Take the sentinel back out so Back is one press again, and expect (and ignore) the popstate that doing so causes.
    if (!leaving && isSentinel(env.history.state)) {
      ignoredPops++;
      env.history.back();
    }
    leaving = false;
  };

  return {
    acquire(msg) {
      const holder = { message: msg };
      holders.add(holder);
      if (!installed) install();
      let released = false;
      return () => {
        if (released) return;
        released = true;
        holders.delete(holder);
        // A hand-off acquires again within the tick: only a guard that is STILL unheld after it is let go of.
        if (holders.size === 0) env.defer(() => holders.size === 0 && installed && uninstall());
      };
    },
    state: () => ({ installed, holders: holders.size, pendingPops: ignoredPops }),
  };
}
