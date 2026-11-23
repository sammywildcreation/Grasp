/**
 * Refresh the sidebar's Recent list, then go (23 Nov 2026). When a source becomes ready the screen navigates to it, and a navigation does not re-render the
 * layout the Recent list lives in, so a title the job wrote seconds ago would not show. The refresh is a server action that re-renders the layout in its own
 * response; it runs FIRST so the sidebar is right when the source opens, and it is BOUNDED: a slow link or a failed action must never hold a person back from
 * the source they were waiting for, so `go` runs when the refresh settles OR after `waitMs`, whichever is first, and never twice.
 */
export const REFRESH_WAIT_MS = 1500;

export type RefreshThenGoDeps = {
  refresh: () => Promise<unknown>;
  go: () => void;
  /** Resolves after `ms`. Injected so a test does not wait. */
  wait: (ms: number) => Promise<void>;
  waitMs?: number;
};

export async function refreshThenGo({ refresh, go, wait, waitMs = REFRESH_WAIT_MS }: RefreshThenGoDeps): Promise<void> {
  let settled: Promise<void>;
  try {
    settled = Promise.resolve(refresh()).then(
      () => undefined,
      () => undefined,
    );
  } catch {
    settled = Promise.resolve();
  }
  await Promise.race([settled, wait(waitMs)]);
  go();
}
