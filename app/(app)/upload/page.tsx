import { UploadShell } from "@/components/UploadShell";
import { SAMPLE_PARAM, SAMPLE_READY, wantsSample } from "@/lib/sample";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Add a source — Grasp" };

/**
 * New source: Document / Audio & video / Record. Home's three boxes arrive with `?tab=audio` or `?tab=record` so the
 * right tab is already active; anything else (or nothing) is the Document tab.
 */
export default async function UploadPage({ searchParams }: { searchParams: Promise<{ tab?: string; [SAMPLE_PARAM]?: string }> }) {
  const { tab, [SAMPLE_PARAM]: sampleParam } = await searchParams;
  const initialTab = tab === "audio" || tab === "record" || tab === "link" ? tab : "document";
  // `?sample=1` starts the sample document ONLY for someone with no sources (`lib/sample.ts`): a stale link on an account that has sources since does nothing. The count is asked only when the
  // parameter is present, so the ordinary New source screen costs no extra query.
  let sample = false;
  if (SAMPLE_READY && sampleParam !== undefined) {
    const supabase = await createClient();
    const { count } = await supabase.from("sources").select("id", { count: "exact", head: true });
    sample = wantsSample(sampleParam, count ?? 1);
  }
  return <UploadShell initialTab={initialTab} sample={sample} />;
}
