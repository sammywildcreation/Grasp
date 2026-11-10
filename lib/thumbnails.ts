/**
 * Signing a list of sources' thumbnails (video, 10 Nov 2026): the Library and the Home snippet show a video's one frame where a document
 * shows its icon. ONE call for all of them (`createSignedUrls`), made on the server beside the query that found the rows, so the browser
 * never makes a request per row. A thumbnail that cannot be signed is a card with its icon, never an error. Only video rows carry a path.
 */
import type { SupabaseClient } from "@supabase/supabase-js";

export async function signThumbnails(
  supabase: SupabaseClient,
  rows: { id: string; thumbnail_path?: string | null }[],
): Promise<Map<string, string>> {
  const withPath = rows.filter((r): r is { id: string; thumbnail_path: string } => typeof r.thumbnail_path === "string" && r.thumbnail_path.length > 0);
  const out = new Map<string, string>();
  if (withPath.length === 0) return out;
  const { data } = await supabase.storage.from("sources").createSignedUrls(
    withPath.map((r) => r.thumbnail_path),
    60 * 60,
  );
  for (const [i, row] of withPath.entries()) {
    const hit = data?.[i];
    if (hit && !hit.error && hit.signedUrl) out.set(row.id, hit.signedUrl);
  }
  return out;
}
