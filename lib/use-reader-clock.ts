"use client";

import { useState, useSyncExternalStore } from "react";
import { createReaderClock, type ReaderClock } from "./reader-clock";

/** The reader's time zone, instant and calendar date (see `reader-clock.ts`). No timer. */
export function useReaderClock(): ReaderClock {
  const [clock] = useState(() =>
    createReaderClock({
      tz: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
      now: () => Date.now(),
      doc: typeof document === "undefined" ? null : document,
      win: typeof window === "undefined" ? null : window,
    }),
  );
  return useSyncExternalStore(clock.subscribe, clock.getSnapshot, clock.getSnapshot);
}
