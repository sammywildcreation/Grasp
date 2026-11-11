"use client";

import { useEffect } from "react";
import { createLeaveGuard, type LeaveGuard } from "./leave-guard";

/**
 * Warn before the reader leaves a page that holds something that cannot be made again (Record, 11 Nov 2026). The rules, and why they are what they are, are
 * in `leave-guard.ts`; this is the hook. There is ONE guard for the page, and every caller is a holder of it, which is what lets a recording pass from the
 * recorder to the upload screen without the guard ever letting go (and without ever asking the reader a question they did not cause).
 */
let shared: LeaveGuard | null = null;
const guard = (): LeaveGuard =>
  (shared ??= createLeaveGuard({
    win: window,
    doc: document,
    history: window.history,
    location: window.location,
    confirm: (m) => window.confirm(m),
    defer: (fn) => void setTimeout(fn, 0),
  }));

export function useLeaveGuard(active: boolean, message: string): void {
  useEffect(() => {
    if (!active) return;
    return guard().acquire(message);
  }, [active, message]);
}
