import type { SupabaseClient } from "jsr:@supabase/supabase-js@2";
import type { ClaimStore } from "./claim.ts";

/**
 * The claim against the real `activities` table. The statements are the ones
 * generate-summary has always made; only the place they live has moved.
 */
export function supabaseClaimStore(
  db: SupabaseClient,
  who: { sourceId: string; userId: string; kind: string },
): ClaimStore {
  return {
    async updateIfIdle(id, values, cutoffIso) {
      const { data, error } = await db
        .from("activities")
        .update(values)
        .eq("id", id)
        .or(`status.not.in.(processing,pending),updated_at.lt.${cutoffIso}`)
        .select("id");
      if (error) return { error: error.message };
      return { claimed: !!data && data.length > 0 };
    },

    async insert(values) {
      const { data, error } = await db
        .from("activities")
        .insert({ source_id: who.sourceId, user_id: who.userId, kind: who.kind, ...values })
        .select("id")
        .single();
      if (error?.code === "23505") return { conflict: true };
      if (error || !data) return { error: error?.message ?? "Could not start generation" };
      return { id: data.id };
    },

    async findId() {
      const { data } = await db
        .from("activities")
        .select("id")
        .eq("source_id", who.sourceId)
        .eq("kind", who.kind)
        .single();
      return data?.id ?? null;
    },
  };
}
