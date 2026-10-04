"use client";

import { useCallback, useEffect, useRef } from "react";
import { createClient } from "@/lib/supabase/client";
import { createRowWatcher, createStartGate } from "@/lib/row-watcher";
import { describeRow, nextInstanceId, trace } from "@/lib/watch-debug";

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
  pollMs?: number;
}) {
  // Keep the latest callbacks without making them resubscribe. Assigned in an
  // effect, not during render: writing a ref during render is a React rule
  // violation, and it would also have re-armed `start` on every render.
  const onRowRef = useRef(onRow);
  const isTerminalRef = useRef(isTerminal);
  const startRef = useRef(start);
  const startGate = useRef(createStartGate());
  const watcherRef = useRef<ReturnType<typeof createRowWatcher<T>> | null>(null);

  useEffect(() => {
    onRowRef.current = onRow;
    isTerminalRef.current = isTerminal;
    startRef.current = start;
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
      onError: (error) =>
        console.warn(`useWatchedRow: reading ${table} failed —`, error),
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
      subscribe: (deliver, subscribed) => {
        const channel = supabase
          .channel(`watch:${table}:${value}`)
          // Realtime reports a table missing from the publication, and an
          // unusable filter, as a system message — it is the only place that
          // shows up, so the probe records every one.
          .on("system", {}, (payload) => log("channel-system", { payload }))
          .on(
            "postgres_changes",
            { event: "*", schema: "public", table, filter },
            ({ new: row }) => deliver(row as T),
          )
          .subscribe((status, error) => {
            log("channel-status", {
              status,
              error: error ? String(error.message ?? error) : undefined,
              socketConnected: supabase.realtime.isConnected(),
            });
            if (status === "SUBSCRIBED") subscribed();
          });
        return () => {
          void supabase.removeChannel(channel);
        };
      },
    });

    watcherRef.current = watcher;
    (watcher as unknown as { instance?: number }).instance = instance;
    watcher.open();

    return () => {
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
