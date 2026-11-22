import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * One Realtime channel for one watcher.
 *
 * **The topic is unique per watcher, and that is the whole point of this file.**
 * `@supabase/realtime-js` resolves a channel by topic: `channel(topic)` returns the
 * EXISTING channel if that topic is registered, and `.on("postgres_changes", …)`
 * on a channel that has already subscribed throws. The topic used to be
 * `watch:<table>:<id>`, so the moment a source page mounted a second watcher on the
 * same table and source — the quiz panel beside the summary panel — the second one
 * got the first one's already-joining channel back and the page crashed on load:
 * "cannot add `postgres_changes` callbacks for realtime:watch:activities:… after
 * `subscribe()`".
 *
 * Two things follow from a per-watcher topic, and the second was a bug nobody had
 * reproduced: (1) one watcher's cleanup cannot remove the other's channel, and
 * (2) `removeChannel` is async and the topic stays registered until it finishes,
 * so a watcher that re-subscribed fast enough (React's double-invoked effects, a
 * changed dependency) could be handed back the channel that was being torn down.
 *
 * **The accepted cost** is one subscription per watcher per open source, each
 * hearing the other watchers' events and discarding them (a Realtime filter takes
 * one condition, so a watcher cannot ask for only its kind). With four activity
 * kinds that is four channels on one source page. If a page ever mounts many
 * watchers, one shared channel with a ref-counted fan-out becomes worth building;
 * until then it would be machinery with its own failure modes, built to save a
 * cost nobody has measured.
 */
export function watchChannelTopic(table: string, value: string, instance: number | string): string {
  return `watch:${table}:${value}:${instance}`;
}

export function openWatchChannel<T>(
  supabase: SupabaseClient,
  opts: {
    table: string;
    /** A postgres_changes filter, e.g. `source_id=eq.${id}`. */
    filter: string;
    /** The value after `eq.` in the filter; names the channel. */
    value: string;
    /** Unique per watcher. */
    instance: number | string;
    deliver: (row: T) => void;
    /**
     * A DELETE arrived; `old` is what Realtime knows of the row that went (with `replica identity full`, every column; otherwise only
     * the key). Without this a DELETE used to be handed to `deliver` as `new`, which for a delete is an EMPTY object: a screen was told
     * "here is the row" and given nothing. Deletes never reach `deliver` now.
     */
    deleted?: (old: Record<string, unknown>) => void;
    subscribed: () => void;
    /** The probe. Gets `channel-open` (with the topic) and `channel-status`. */
    log?: (event: string, detail?: Record<string, unknown>) => void;
  },
): () => void {
  const { table, filter, value, instance, deliver, deleted, subscribed, log } = opts;
  const topic = watchChannelTopic(table, value, instance);
  // Named in the trace before anything can throw, so the watcher that refused is
  // visible: it is the one with a channel-open and no channel-status after it.
  log?.("channel-open", { topic });

  const channel = supabase
    .channel(topic)
    // Realtime reports a table missing from the publication, and an unusable
    // filter, as a system message — it is the only place that shows up, so the
    // probe records every one.
    .on("system", {}, (payload) => log?.("channel-system", { topic, payload }))
    .on("postgres_changes", { event: "*", schema: "public", table, filter }, (payload) => {
      if (payload.eventType === "DELETE") {
        deleted?.((payload.old ?? {}) as Record<string, unknown>);
        return;
      }
      deliver(payload.new as T);
    })
    .subscribe((status, error) => {
      log?.("channel-status", {
        topic,
        status,
        error: error ? String(error.message ?? error) : undefined,
        socketConnected: supabase.realtime.isConnected(),
      });
      if (status === "SUBSCRIBED") subscribed();
    });

  return () => {
    void supabase.removeChannel(channel);
  };
}
