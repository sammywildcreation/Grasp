import { RUNNING_WINDOW_MS } from "../supabase/functions/_shared/claim";

/**
 * When a background job stops without saying so.
 *
 * An Edge Function worker is killed at its wall-clock limit — 150s on the free
 * plan — and a killed worker does not run its catch block. So the row it was
 * working on keeps whatever status it had, which is "processing", forever. The
 * UI then shows a spinner that can never finish.
 *
 * Nothing client-side can prevent that. What it can do is stop pretending. Any
 * job still processing well past the point a worker could still be alive is
 * not slow, it is gone.
 */
export const WORKER_WALL_CLOCK_MS = 150_000;

/**
 * Generous margin over the wall clock, so a slow job is never called dead.
 *
 * Not written down here: it is the window the server uses to refuse a second
 * start, and the UI must call a run stalled at exactly the point the server
 * stops treating it as running. One definition, in the shared claim module,
 * which has no runtime dependencies and so can be imported by both sides.
 */
export const STALLED_AFTER_MS = RUNNING_WINDOW_MS;

export function isStalled(
  status: string,
  updatedAt: string | null | undefined,
  now = Date.now(),
): boolean {
  if (status !== "processing" && status !== "pending") return false;
  if (!updatedAt) return false;
  const started = new Date(updatedAt).getTime();
  if (Number.isNaN(started)) return false;
  return now - started > STALLED_AFTER_MS;
}
