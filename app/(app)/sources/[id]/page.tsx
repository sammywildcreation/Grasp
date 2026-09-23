import { notFound } from "next/navigation";
import { ThreePanelLayout } from "@/components/ThreePanelLayout";
import { DocumentText } from "@/components/DocumentText";
import { RenderTrace } from "@/components/RenderTrace";
import { SummaryPanel, type Section } from "@/components/SummaryPanel";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/**
 * A source and what has been made from it.
 *
 * Centre is the document's extracted text — which is also the check on the
 * citations: the page chip beside a section names a page, and that page's text
 * is right there to compare it against. Right is the summary panel.
 */
export default async function SourcePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = await createClient();

  // RLS scopes all three of these to the owner.
  const { data: source } = await supabase
    .from("sources")
    .select("id, title, status, page_count, error_message, updated_at")
    .eq("id", id)
    .single();

  if (!source) notFound();

  const { data: pages } = await supabase
    .from("source_pages")
    .select("page, text")
    .eq("source_id", id)
    .order("page");

  const { data: activity } = await supabase
    .from("activities")
    .select("id, status, error_code, error_message, updated_at, progress_done, progress_total")
    .eq("source_id", id)
    .eq("kind", "summary")
    .maybeSingle();

  const { data: summary } = activity
    ? await supabase
        .from("summaries")
        .select("overview, sections")
        .eq("activity_id", activity.id)
        .maybeSingle()
    : { data: null };

  // Development only, server side. Says how many times this page is rendered
  // for one open, and with what. A second render with a different page count
  // would explain a pane that empties and refills.
  if (process.env.NODE_ENV === "development") {
    console.log(
      `[server] /sources/${id} rendered — status=${source.status} pages=${pages?.length ?? 0} activity=${activity?.status ?? "none"}`,
    );
  }

  return (
    <ThreePanelLayout
      sidebar={null}
      main={
        <div className="flex flex-col gap-6 p-8">
          <RenderTrace
            label="document-pane"
            detail={`${pages?.length ?? 0} pages, source ${source.status}`}
          />
          <div>
            <h1 className="text-page-title font-display text-text-strong-950">
              {source.title}
            </h1>
            {source.page_count ? (
              <p className="mt-2 text-small text-text-soft-400">
                {source.page_count} pages
              </p>
            ) : null}
          </div>

          {(pages ?? []).map((p) => (
            <div key={p.page} className="flex flex-col gap-2">
              <p className="text-micro-label uppercase tracking-wide text-text-soft-400">
                Page {p.page}
              </p>
              <DocumentText text={p.text} />
            </div>
          ))}
        </div>
      }
      panel={
        <div className="p-6">
          <SummaryPanel
            sourceId={source.id}
            sourceStatus={source.status}
            sourceError={source.error_message}
            sourceUpdatedAt={source.updated_at}
            initial={{
              status: activity
                ? (activity.status as "pending" | "processing" | "ready" | "failed")
                : "none",
              errorCode: activity?.error_code ?? null,
              errorMessage: activity?.error_message ?? null,
              updatedAt: activity?.updated_at ?? null,
              progressDone: activity?.progress_done ?? 0,
              progressTotal: activity?.progress_total ?? 0,
              overview: summary?.overview ?? "",
              sections: ((summary?.sections ?? []) as Section[]) ?? [],
            }}
          />
        </div>
      }
    />
  );
}
