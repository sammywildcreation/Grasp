"use client";

import { useCallback, useEffect, useRef } from "react";
import { createClient } from "@/lib/supabase/client";
import { classifyAuthCheck, createRowWatcher, createStartGate, isJwtRejected, RowGoneError } from "@/lib/row-watcher";
import { openWatchChannel } from "@/lib/watch-channel";
import { connectionMonitor } from "@/lib/connection-state";
import { describeRow, nextInstanceId, trace } from "@/lib/watch-debug";

/** Untuned: two failed reads in a row (about eight seconds at the default poll) before a screen is told. */
export const FAILED_READS_BEFORE_REPORT = 2;

/**
 * Watch a row that a background job is working on.
 *
 * Realtime alone is not enough, and the reason cost a real document. Joining a
 * channel is a round trip; triggering the job is immediate. An extraction that
 * takes ten milliseconds finishes and emits its UPDATE before the subscription
 * exists, and a postgres_changes subscription has no replay — the event is
 * gone. The UI then waits forever for something that already happened.
 *
 * So three things, in this order:
 *
 *   1. Subscribe first, and only start the job once the channel is live. The
 *      caller passes `start` and it is invoked once per watched row, after
 *      SUBSCRIBED.
 *   2. Catch up immediately after joining, because the row may already have
 *      moved before step 1 finished on a retry or a reload.
 *   3. Poll slowly underneath. Realtime drops for reasons that have nothing to
 *      do with this race — sleep, network changes, a dropped socket — and a
 *      job whose only notification channel is gone is indistinguishable from a
 *      hung one. Polling is the backstop, not the mechanism.
 *
 * A terminal row pauses the polling and never silences the watcher: a panel
 * opened on a finished summary that is then asked for a new one must hear the
 * new run. That was a latch here, and it left the screen on "processing" for
 * eight minutes after the server had written "ready". The rules live, and are
 * tested, in lib/row-watcher.ts.
 *
 * Returns `refresh`, for a caller that has just started new work: it resumes
 * polling and reads the row now, so a dropped socket cannot hide the new run.
 */
export function useWatchedRow<T extends Record<string, unknown>>({
  table,
  select,
  filter,
  enabled,
  isTerminal,
  onRow,
  start,
  onError,
  onRecover,
  onStartError,
  match,
  pollMs = 4000,
}: {
  table: string;
  select: string;
  /** A postgres_changes filter, e.g. `id=eq.${id}`. */
  filter: string;
  /**
   * Extra equality conditions for the catch-up fetch only.
   *
   * A postgres_changes filter takes one condition, so the realtime side has to
   * match broadly and discard in onRow. The fetch has no such limit, and needs
   * the narrower match: selecting activities by source_id alone returns every
   * kind, and maybeSingle errors on more than one row. That is latent today
   * and breaks the moment a quiz exists beside a summary.
   */
  match?: Record<string, string>;
  enabled: boolean;
  isTerminal: (row: T) => boolean;
  onRow: (row: T) => void;
  /** Started once, after the channel is live. */
  start?: () => Promise<void> | void;
  /**
   * The row could not be read for `FAILED_READS_BEFORE_REPORT` polls in a row (the connection or the session is gone).
   * Until this existed the failure was a `console.warn` and every waiting screen froze on its last message. A caller
   * that shows a working message passes this and stops showing it. Called once per streak.
   */
  onError?: (error: unknown) => void;
  /** Reads work again after `onError` was called. Take the message down. */
  onRecover?: () => void;
  /** `start` rejected: the request never reached the server, so the job is not running. */
  onStartError?: (error: unknown) => void;
  pollMs?: number;
}) {
  // Keep the latest callbacks without making them resubscribe. Assigned in an
  // effect, not during render: writing a ref during render is a React rule
  // violation, and it would also have re-armed `start` on every render.
  const onRowRef = useRef(onRow);
  const isTerminalRef = useRef(isTerminal);
  const startRef = useRef(start);
  const onErrorRef = useRef(onError);
  const onRecoverRef = useRef(onRecover);
  const onStartErrorRef = useRef(onStartError);
  const startGate = useRef(createStartGate());
  const watcherRef = useRef<ReturnType<typeof createRowWatcher<T>> | null>(null);

  useEffect(() => {
    onRowRef.current = onRow;
    isTerminalRef.current = isTerminal;
    startRef.current = start;
    onErrorRef.current = onError;
    onRecoverRef.current = onRecover;
    onStartErrorRef.current = onStartError;
  });

  // Serialised so the effect compares by value, not by object identity.
  const matchJson = match ? JSON.stringify(match) : "";

  useEffect(() => {
    if (!enabled) return;

    const supabase = createClient();
    const column = filter.split("=")[0];
    const value = filter.slice(filter.indexOf("eq.") + 3);
    const watchKey = `${table}|${filter}|${matchJson}`;
    const instance = nextInstanceId();
    const connectionKey = `watch:${instance}`;
    const log = (event: string, detail?: Record<string, unknown>) =>
      trace("watcher", event, { instance, ...detail });
    log("hook-effect-open", { watchKey, enabled, pollMs });

    const watcher = createRowWatcher<T>({
      pollMs,
      trace: (event, detail) =>
        log(event, detail && "row" in detail ? { ...detail, row: describeRow(detail.row) } : detail),
      isTerminal: (row) => isTerminalRef.current(row),
      onRow: (row) => onRowRef.current(row),
      start: () => startRef.current?.(),
      claimStart: () => startGate.current.claim(watchKey),
      // Two in a row: a poll is every 4 seconds, and one dropped read on a weak connection is not an outage.
      reportAfter: FAILED_READS_BEFORE_REPORT,
      // The offline banner's evidence (lib/connection-state.ts): a failure streak asks the monitor to check, a recovery proves a route.
      onError: (error) => {
        console.warn(`useWatchedRow: reading ${table} failed —`, error);
        // A row that is gone for a reason we KNOW (a dead session, a deleted row) is not evidence about the network, so it does not
        // ask the monitor to check; an unexplained one still might be.
        if ((!(error instanceof RowGoneError) || error.kind === "unknown") && !isJwtRejected(error)) connectionMonitor().readsFailed(connectionKey);
        onErrorRef.current?.(error);
      },
      onRecover: () => {
        connectionMonitor().readsRecovered(connectionKey);
        onRecoverRef.current?.();
      },
      onStartError: (error) => {
        console.warn(`useWatchedRow: starting the job for ${table} failed —`, error);
        onStartErrorRef.current?.(error);
      },
      every: (fn, ms) => {
        const id = setInterval(fn, ms);
        return () => clearInterval(id);
      },
      fetchRow: async () => {
        let query = supabase.from(table).select(select).eq(column, value);
        for (const [key, val] of Object.entries(matchJson ? JSON.parse(matchJson) : {})) {
          query = query.eq(key, val as string);
        }
        const { data, error } = await query.maybeSingle();
        if (error) throw error;
        return data as T | null;
      },
      // Asked only after a row that was there has read empty twice: is there still a session? (22 Nov 2026)
      whyGone: async () => {
        const { data, error } = await supabase.auth.getUser();
        return classifyAuthCheck({ user: data?.user ?? null, error });
      },
      subscribe: (deliver, subscribed, onDeleted) =>
        openWatchChannel<T>(supabase, {
          table,
          filter,
          value,
          // Unique per watcher: two watchers on one source must not share a
          // channel. See lib/watch-channel.ts.
          instance,
          deliver,
          // The filter is broad (a source's activities are every kind), so a DELETE counts only if what went is THIS watch's row. When
          // Realtime cannot say (it carries only the key), it is ignored here and the empty read finds it.
          deleted: (old) => {
            if (String(old[column]) !== value) return;
            for (const [key, val] of Object.entries(matchJson ? JSON.parse(matchJson) : {})) {
              if (String(old[key]) !== String(val)) return;
            }
            onDeleted?.();
          },
          subscribed,
          log,
        }),
    });

    watcherRef.current = watcher;
    (watcher as unknown as { instance?: number }).instance = instance;
    watcher.open();

    return () => {
      connectionMonitor().readsGone(connectionKey);
      log("hook-effect-cleanup", {
        wasCurrent: watcherRef.current === watcher,
      });
      watcher.close();
      if (watcherRef.current === watcher) watcherRef.current = null;
    };
  }, [table, select, filter, enabled, pollMs, matchJson]);

  /** Look at the row again now. See the note at the top. */
  const refresh = useCallback(() => {
    const current = watcherRef.current as unknown as { instance?: number } | null;
    trace("watcher", "refresh-called", {
      reachedInstance: current?.instance ?? null,
      hasWatcher: current !== null,
    });
    watcherRef.current?.refresh();
  }, []);
  return { refresh };
}
