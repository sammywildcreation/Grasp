"use client";

import { useEffect, useRef } from "react";
import { createClient } from "@/lib/supabase/client";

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
 *      caller passes `start` and it is invoked exactly once, after SUBSCRIBED.
 *   2. Catch up immediately after joining, because the row may already have
 *      moved before step 1 finished on a retry or a reload.
 *   3. Poll slowly underneath. Realtime drops for reasons that have nothing to
 *      do with this race — sleep, network changes, a dropped socket — and a
 *      job whose only notification channel is gone is indistinguishable from a
 *      hung one. Polling is the backstop, not the mechanism.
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
  // violation, and it would also have re-armed `start` on every render, which
  // would have broken the exactly-once guarantee below.
  const onRowRef = useRef(onRow);
  const isTerminalRef = useRef(isTerminal);
  const startRef = useRef(start);
  const startedRef = useRef(false);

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
    let done = false;

    const column = filter.split("=")[0];
    const value = filter.slice(filter.indexOf("eq.") + 3);

    const settle = (row: T | null | undefined) => {
      if (!row || done) return;
      onRowRef.current(row);
      if (isTerminalRef.current(row)) {
        done = true;
        clearInterval(poll);
      }
    };

    const fetchNow = async () => {
      let query = supabase.from(table).select(select).eq(column, value);
      for (const [key, val] of Object.entries(matchJson ? JSON.parse(matchJson) : {})) {
        query = query.eq(key, val as string);
      }
      const { data } = await query.maybeSingle();
      settle(data as T | null);
    };

    const channel = supabase
      .channel(`watch:${table}:${value}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table, filter },
        ({ new: row }) => settle(row as T),
      )
      .subscribe(async (status) => {
        if (status !== "SUBSCRIBED") return;

        // The channel is live, so nothing from here on can be missed.
        if (!startedRef.current && startRef.current) {
          startedRef.current = true;
          await startRef.current();
        }
        await fetchNow();
      });

    const poll = setInterval(fetchNow, pollMs);

    return () => {
      done = true;
      clearInterval(poll);
      supabase.removeChannel(channel);
    };
  }, [table, select, filter, enabled, pollMs, matchJson]);
}
