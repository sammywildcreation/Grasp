import { notFound } from "next/navigation";
import { ThreePanelLayout } from "@/components/ThreePanelLayout";
import { DocumentText } from "@/components/DocumentText";
import { PdfPage } from "@/components/PdfPage";
import { SummaryPanel, type Section } from "@/components/SummaryPanel";
import { createTimer } from "@/lib/measure";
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

  // Measuring before changing anything. Each query is timed separately, and
  // the page text is weighed, because "the page is slow" is not a finding —
  // which query and how many bytes is.
  const { time, format } = createTimer();

  // RLS scopes all three of these to the owner.
  // These three do not depend on each other, so they go together. Measured
  // sequentially at 198ms, 673ms and 209ms — about 200ms of that is the round
  // trip itself, paid three times for no reason.
  //
  // Region-pinning makes each round trip cheap, which is the larger fix, but
  // three trips is wrong at any latency.
  const [{ data: source }, { data: pages }, { data: activity }] =
    await Promise.all([
      time(
        "source",
        supabase
          .from("sources")
          .select(
            "id, title, status, page_count, error_message, updated_at, storage_path",
          )
          .eq("id", id)
          .single(),
      ),
      time(
        "source_pages",
        supabase
          .from("source_pages")
          .select("page, text")
          .eq("source_id", id)
          .order("page"),
      ),
      time(
        "activity",
        supabase
          .from("activities")
          .select(
            "id, status, error_code, error_message, updated_at, progress_done, progress_total",
          )
          .eq("source_id", id)
          .eq("kind", "summary")
          .maybeSingle(),
      ),
    ]);

  if (!source) notFound();

  // Signed here, not fetched by the browser. The bucket is private, so the PDF
  // needs a signed URL either way — and asking the server for one from the
  // client would be a Lagos-to-London round trip to learn something the server
  // already knew while rendering this page.
  const { data: signed } = source.storage_path
    ? await time(
        "sign",
        supabase.storage
          .from("sources")
          .createSignedUrl(source.storage_path, 60 * 60),
      )
    : { data: null };

  // This one does depend on the activity, so it cannot join the batch above.
  const { data: summary } = activity
    ? await time(
        "summary",
        supabase
          .from("summaries")
          .select("overview, sections")
          .eq("activity_id", activity.id)
          .maybeSingle(),
      )
    : { data: null };

  if (process.env.NODE_ENV === "development") {
    const chars = (pages ?? []).reduce((n, p) => n + (p.text?.length ?? 0), 0);
    console.log(
      `[page] /sources/${id} — ${format()} | ${pages?.length ?? 0} pages, ` +
        `${(chars / 1024).toFixed(1)} KB of text`,
    );
  }

  return (
    <ThreePanelLayout
      sidebar={null}
      main={
        <div className="flex flex-col gap-6 p-8">
          {/* Piece one: one real page from the actual file, above the
              extracted text so both can be compared side by side. The text
              stays until the full document view replaces it. */}
          {signed?.signedUrl ? (
            <PdfPage url={signed.signedUrl} pageNumber={1} />
          ) : null}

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
