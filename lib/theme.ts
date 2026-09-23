/**
 * Theme: Light, Dark, or System, remembered across visits.
 *
 * Dark mode switches by class — `dark` on <html> — which is the Phase 0
 * decision and the reason `@custom-variant dark` in globals.css matches
 * `.dark` and its descendants rather than a media query. System is a stored
 * *choice* that resolves to a class, not a third mode: the class is still the
 * only thing the stylesheet ever sees.
 *
 * State lives here rather than in the component because the sidebar can be on
 * screen more than once — the style guide renders three — and every switch has
 * to show the same answer. Components subscribe; they do not each keep a copy.
 */
export type Theme = "light" | "dark" | "system";

export const THEME_STORAGE_KEY = "grasp-theme";

export const themeOptions: { value: Theme; label: string }[] = [
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
  { value: "system", label: "System" },
];

/**
 * Runs before first paint, inlined at the top of <body>, so the page is never
 * drawn in the wrong theme and then corrected. It is deliberately the same
 * rule as `resolve` below and reads the same key — built from the constant so
 * the two cannot drift apart.
 *
 * Anything unrecognised, including a missing value, falls through to the
 * system preference. localStorage throws outright in some privacy modes, so
 * the whole thing sits in a try/catch and does nothing rather than breaking
 * the page.
 */
export const themeScript = `(function(){try{var t=localStorage.getItem(${JSON.stringify(
  THEME_STORAGE_KEY,
)});var d=t==="dark"||(t!=="light"&&matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.classList.toggle("dark",d)}catch(e){}})()`;

let current: Theme | null = null;
const listeners = new Set<() => void>();

function read(): Theme {
  try {
    const stored = localStorage.getItem(THEME_STORAGE_KEY);
    if (stored === "light" || stored === "dark" || stored === "system") {
      return stored;
    }
  } catch {
    // Storage disabled. System is the honest answer.
  }
  return "system";
}

export function prefersDark() {
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

export function applyTheme(theme: Theme) {
  const dark = theme === "dark" || (theme === "system" && prefersDark());
  document.documentElement.classList.toggle("dark", dark);
}

export function subscribeToTheme(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Cached, because useSyncExternalStore compares snapshots by identity. */
export function getTheme(): Theme {
  if (current === null) current = read();
  return current;
}

/**
 * The server cannot know which theme this browser chose — the choice lives in
 * localStorage. Null means "not resolved yet", which renders the control with
 * nothing selected for the one frame before hydration.
 */
export function getServerTheme(): Theme | null {
  return null;
}

export function setTheme(next: Theme) {
  current = next;
  try {
    localStorage.setItem(THEME_STORAGE_KEY, next);
  } catch {
    // Not remembered, but still applied for this session.
  }
  applyTheme(next);
  for (const listener of listeners) listener();
}
