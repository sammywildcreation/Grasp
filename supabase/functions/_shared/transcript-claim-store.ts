import type { SupabaseClient } from "jsr:@supabase/supabase-js@2";
import type { ClaimStore } from "./claim.ts";

/**
 * The claim against the `transcripts` row. The same three statements `supabaseClaimStore` makes against `activities`,
 * with the row keyed by its source (a source has one transcript, so the source id IS the row's id here).
 *
 * The state lives on the transcript row, not on a new `sources.status` value (Sam, 28 Oct 2026).
 */
export function transcriptClaimStore(db: SupabaseClient, who: { sourceId: string }): ClaimStore {
  return {
    async updateIfIdle(id, values, cutoffIso) {
      const { data, error } = await db
        .from("transcripts")
        .update(values)
        .eq("source_id", id)
        .or(`status.not.in.(processing,pending),updated_at.lt.${cutoffIso}`)
        .select("source_id");
      if (error) return { error: error.message };
      return { claimed: !!data && data.length > 0 };
    },

    async insert(values) {
      const { data, error } = await db
        .from("transcripts")
        .insert({ source_id: who.sourceId, provider: "groq", ...values })
        .select("source_id")
        .single();
      if (error?.code === "23505") return { conflict: true };
      if (error || !data) return { error: error?.message ?? "Could not start transcription" };
      return { id: data.source_id };
    },

    async findId() {
      const { data } = await db.from("transcripts").select("source_id").eq("source_id", who.sourceId).maybeSingle();
      return data?.source_id ?? null;
    },
  };
}
