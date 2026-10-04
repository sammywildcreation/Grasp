/**
 * Which rows are worth acting on.
 *
 * A row can reach the panel several times and out of order: Realtime delivers it,
 * the poll fetches it again, and after a stall Realtime delivers a burst of
 * events that are older than something already on screen. The first live trace
 * shows it: one `ready`-to-`processing` change produced five deliveries — a
 * fetch, three events (two of them older than the fetch, one equal) and a poll —
 * and each one started a round trip for the summary's sections, four of them
 * inside one and a half seconds. On a slow connection, which is most of the
 * people this is for, that is real waste. Worse, an OLDER row applied after a
 * newer one makes the screen go backwards for a moment.
 *
 * The activity row does not carry its section count, so what the panel knows
 * BEFORE it fetches is the row's own version: `updated_at`, which every write
 * bumps. A row is acted on only if it is newer than the newest already applied.
 *
 * Server timestamps only. Nothing here reads the browser's clock, which runs
 * about 0.3 s behind the database's in the trace.
 */
export type RowVerdict = "apply" | "stale" | "duplicate";

/** [whole seconds, microseconds]. Postgres timestamps carry six digits. */
type Version = [number, number];

const ISO = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(?:\.(\d+))?(Z|[+-]\d{2}:\d{2})$/;

/**
 * Parsed to the microsecond. `Date.parse` would stop at the millisecond and call
 * two real writes in the same millisecond one row, and a newer row skipped as a
 * duplicate is a summary that stops updating.
 */
export function parseVersion(updatedAt: string | null | undefined): Version | null {
  if (!updatedAt) return null;
  const m = ISO.exec(updatedAt);
  if (!m) return null;
  const seconds = Date.parse(`${m[1]}${m[3]}`) / 1000;
  if (Number.isNaN(seconds)) return null;
  const micros = Number(`${m[2] ?? ""}000000`.slice(0, 6));
  return [seconds, micros];
}

const compare = (a: Version, b: Version) => a[0] - b[0] || a[1] - b[1];

export function createRowGate(seed?: string | null) {
  let newest: Version | null = parseVersion(seed);

  return {
    /**
     * `apply` if this row is newer than anything applied, and it becomes the
     * newest. `duplicate` if it is the same version. `stale` if it is older.
     *
     * A row with no readable version always applies: with nothing to compare,
     * blocking it would be guessing, and a screen that ignores a row is worse
     * than one that re-reads it.
     */
    accept(updatedAt: string | null | undefined): RowVerdict {
      const v = parseVersion(updatedAt);
      if (!v) return "apply";
      if (newest) {
        const c = compare(v, newest);
        if (c < 0) return "stale";
        if (c === 0) return "duplicate";
      }
      newest = v;
      return "apply";
    },
  };
}
