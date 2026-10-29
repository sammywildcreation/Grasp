/** A position in a recording as a reader says it: 4:07, or 1:02:09 past the hour. Rounds down, as a clock does. */
export function formatMediaTime(ms: number): string {
  const total = Math.max(0, Math.floor((Number.isFinite(ms) ? ms : 0) / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const ss = String(s).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}

/** The segment being spoken at `ms`: the last one that has started. Null before the first and for an empty list. */
export function segmentAt<T extends { start_ms: number }>(segments: T[], ms: number): T | null {
  let found: T | null = null;
  for (const s of segments) {
    if (s.start_ms <= ms) found = s;
    else break;
  }
  return found;
}
