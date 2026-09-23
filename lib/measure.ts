/**
 * Timing helpers for development.
 *
 * These live outside components on purpose: calling performance.now() in a
 * render body is an impure call, and React's lint rules are right to object
 * even when the component is an async Server Component that renders once.
 */

export type Timings = { label: string; ms: number }[];

export function createTimer() {
  const timings: Timings = [];

  async function time<T>(label: string, work: PromiseLike<T>): Promise<T> {
    const started = performance.now();
    const result = await work;
    timings.push({ label, ms: Math.round(performance.now() - started) });
    return result;
  }

  function format() {
    return timings.map((t) => `${t.label} ${t.ms}ms`).join(", ");
  }

  return { time, format, timings };
}
