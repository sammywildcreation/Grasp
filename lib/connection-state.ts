/**
 * Whether the app has a usable connection (21 Nov 2026), for the offline banner.
 *
 * **`navigator.onLine` lies in one direction.** `false` is certain: the device has no network interface up. `true` only says an
 * interface is up, and on mobile data it is common to have one with no route to the internet at all. So `true` is never taken as
 * "connected", and an `online` event is never taken as "back": it starts a check, and the check decides.
 *
 * What this uses, and why each is honest:
 * 1. **The browser saying offline** (`navigator.onLine === false`, the `offline` event): certain, and instant.
 * 2. **Repeated failed reads** (`useWatchedRow`'s failure streak, two polls in a row): real evidence that something between the
 *    browser and a server is failing. It is NOT a verdict, because a failed read also happens with the network fine (the session
 *    expired, or Supabase is down while the internet is up), and "You're offline" would then be false. So it TRIGGERS a probe.
 * 3. **The probe** (`probeOrigin`): one `HEAD` to this app's own origin (a static file the proxy does not touch). Any HTTP response
 *    at all, even a 404 or a 500, proves there is a route, so the answer is "reachable"; a network error or a timeout is "not".
 *    It runs only on evidence (a failure streak, the `online` event) and then, while offline, on a backoff (5, 10, 20, then every
 *    30 seconds) until it succeeds. **It never polls while the app is fine.**
 * 4. **A successful read after a reported failure** proves a route exists, so it clears the banner at once.
 *
 * What it cannot see, said plainly: a connection that is up but dead while NOTHING is reading and the browser still says online
 * (an idle dashboard on a network with no route). There is no evidence to act on until something reads. The banner shows as soon as
 * a watched read fails twice or the browser says offline, and not before.
 *
 * The state is `{ offline }` only. Pure: the browser, the clock and the network are all injected, so every rule is tested without one.
 */
export type ConnectionState = { offline: boolean };

export type ConnectionDeps = {
  /** `navigator.onLine`. `false` is certain; `true` proves nothing. */
  browserOnline: () => boolean;
  /** One reachability check. True when ANY response came back. Never throws. */
  probe: () => Promise<boolean>;
  setTimer: (fn: () => void, ms: number) => unknown;
  clearTimer: (handle: unknown) => void;
  /** Waits between checks while offline; the last step repeats. */
  backoffMs?: number[];
};

export const BACKOFF_MS = [5_000, 10_000, 20_000, 30_000];

/**
 * Below `xl` the banner sits at the TOP of the content and pushes the page down, so it never covers the top bar, the reader's toolbar
 * or the minimised sheet's bar. Anything `position: fixed` that is measured from the top of the viewport has to know by how much; the
 * banner publishes it here (its own height plus the gap under it) while it is showing, and removes it when it goes.
 */
export const BANNER_OFFSET_VAR = "--app-banner-h";

export const ONLINE: ConnectionState = { offline: false };

export function createConnectionMonitor(deps: ConnectionDeps) {
  const steps = deps.backoffMs ?? BACKOFF_MS;
  const listeners = new Set<() => void>();
  const failing = new Set<string>();

  let offline = !deps.browserOnline();
  let state: ConnectionState = offline ? { offline: true } : ONLINE;
  /** Bumped by anything definite (the browser's own events, a successful read), so an older probe's answer is not believed. */
  let epoch = 0;
  let verifying = false;
  let timer: unknown = null;
  let attempt = 0;

  const set = (next: boolean) => {
    if (next === offline) return;
    offline = next;
    state = next ? { offline: true } : ONLINE;
    listeners.forEach((l) => l());
  };

  const stopLoop = () => {
    if (timer !== null) deps.clearTimer(timer);
    timer = null;
    attempt = 0;
  };

  const schedule = () => {
    if (timer !== null) return;
    const wait = steps[Math.min(attempt, steps.length - 1)];
    attempt += 1;
    timer = deps.setTimer(() => {
      timer = null;
      void verify();
    }, wait);
  };

  async function verify() {
    if (verifying) return;
    verifying = true;
    const mine = epoch;
    let reachable = false;
    try {
      reachable = await deps.probe();
    } catch {
      reachable = false;
    }
    verifying = false;
    // Something definite happened while the probe was in the air: its answer is about the past. Offline still needs watching.
    if (mine !== epoch) {
      if (offline) schedule();
      return;
    }
    if (reachable) {
      stopLoop();
      set(false);
    } else {
      set(true);
      schedule();
    }
  }

  if (offline) schedule();

  return {
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getState: () => state,

    /** The browser says there is no network. Certain. */
    browserOffline() {
      epoch += 1;
      set(true);
      stopLoop();
      schedule();
    },

    /** The browser says a network is up. NOT trusted: the check decides, and the banner stays until it passes. */
    browserOnline() {
      epoch += 1;
      if (!offline) return;
      stopLoop();
      void verify();
    },

    /** A watched read failed twice in a row. Evidence, not a verdict: the probe decides whether this is the network. */
    readsFailed(id: string) {
      failing.add(id);
      if (offline) {
        schedule();
        return;
      }
      void verify();
    },

    /** A read worked after a reported failure: a route exists. Clears at once. */
    readsRecovered(id: string) {
      failing.delete(id);
      epoch += 1;
      stopLoop();
      set(false);
    },

    /** A watcher went away. It withdraws its evidence; it proves nothing about the network, so an offline state stays until a check passes. */
    readsGone(id: string) {
      failing.delete(id);
    },

    /** For tests: who is currently reporting failure. */
    failingReads: () => [...failing],
  };
}

export type ConnectionMonitor = ReturnType<typeof createConnectionMonitor>;

/**
 * The probe: a `HEAD` to this app's own origin for a static file. The proxy's matcher excludes `favicon.ico`, so it costs no auth work,
 * and `HEAD` carries no body. A response of any status means a route exists; only a network error or the timeout means none.
 */
export async function probeOrigin(
  fetchImpl: typeof fetch = fetch,
  timeoutMs = 5_000,
  now: () => number = Date.now,
): Promise<boolean> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    await fetchImpl(`/favicon.ico?probe=${now()}`, { method: "HEAD", cache: "no-store", signal: controller.signal });
    return true;
  } catch {
    return false;
  } finally {
    clearTimeout(timeout);
  }
}

let singleton: ConnectionMonitor | null = null;

/** The one monitor for the page, created on first use in a browser and wired to the window's own events. */
export function connectionMonitor(): ConnectionMonitor {
  if (singleton) return singleton;
  const monitor = createConnectionMonitor({
    browserOnline: () => typeof navigator === "undefined" || navigator.onLine !== false,
    probe: () => probeOrigin(),
    setTimer: (fn, ms) => setTimeout(fn, ms),
    clearTimer: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
  });
  if (typeof window !== "undefined") {
    window.addEventListener("offline", () => monitor.browserOffline());
    window.addEventListener("online", () => monitor.browserOnline());
  }
  singleton = monitor;
  return monitor;
}

/** `useSyncExternalStore` pieces. The server never knows: it renders online, and the client corrects it after hydration. */
export const subscribeConnection = (listener: () => void) => connectionMonitor().subscribe(listener);
export const getConnectionState = () => connectionMonitor().getState();
export const getServerConnectionState = () => ONLINE;
