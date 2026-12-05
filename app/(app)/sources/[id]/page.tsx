import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { SourceBody } from "@/components/SourceBody";
import { UnfinishedSource } from "@/components/UnfinishedSource";
import { isStuck } from "@/lib/stuck-source";
import { isStalled } from "@/lib/stall";
import { sourceFileState } from "@/lib/source-file";
import { OriginalNotice } from "@/components/OriginalNotice";
import type { MediaChapter, MediaSegment } from "@/components/MediaReader";
import { MediaReaderLive } from "@/components/MediaReaderLive";
import { isTranscriptPending } from "@/lib/transcript-live";
import { rangeFromColumns } from "@/lib/media-range";
import { isTimedKind } from "@/lib/upload";
import { readChaptersOutcome } from "@/lib/chapters-empty";
import type { OriginalState } from "@/lib/original-state";
import {
  SummaryPanel,
  type Section,
  type SummaryState,
} from "@/components/SummaryPanel";
import { createTimer } from "@/lib/measure";
import { createClient } from "@/lib/supabase/server";
import { SOURCE_VIEW_COOKIE, parseSourceView } from "@/lib/source-view";
import { buildIndex } from "@/lib/outline";
import { mediaTopics, topicOptions } from "@/lib/generation-setup";
import { mediaNoun } from "@/lib/source-noun";
import { showsFlashcardsInHistory, type FlashcardRowState } from "@/lib/flashcard-view";
import { showsInHistory, type QuizRowState } from "@/lib/quiz-view";
import { parseQuestion, type QuizTakeData } from "@/lib/quiz-take";
import { parseHeadings } from "@/lib/document-text";

export const dynamic = "force-dynamic";

/**
 * A source and what has been made from it.
 *
 * Centre is the source itself, read either as the rendered PDF or as the
 * extracted text. The text is also the check on the citations: the page chip
 * beside a section names a page, and that page's text is right there to
 * compare it against. Right is the summary panel.
 */
export default async function SourcePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = await createClient();

  // Read before anything is rendered, which is the whole reason this is a
  // cookie: on Text, the PDF is never requested at all.
  const view = parseSourceView(
    (await cookies()).get(SOURCE_VIEW_COOKIE)?.value,
  );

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
  const [
    { data: source },
    { data: pages },
    { data: activity },
    { data: quizActivity },
    { data: flashcardsActivity },
  ] =
    await Promise.all([
      time(
        "source",
        supabase
          .from("sources")
          .select(
            "id, kind, title, status, page_count, error_message, updated_at, storage_path, transcribe_path, outline, duration_ms, size_bytes, original_state, original_state_at, range_start_ms, range_end_ms, thumbnail_path, created_at, has_parts",
          )
          .eq("id", id)
          .single(),
      ),
      time(
        "source_pages",
        supabase
          .from("source_pages")
          .select("page, text, headings")
          .eq("source_id", id)
          .order("page"),
      ),
      time(
        "activity",
        supabase
          .from("activities")
          .select(
            "id, status, error_code, error_message, updated_at, progress_done, progress_total, phase, phase_pages",
          )
          .eq("source_id", id)
          .eq("kind", "summary")
          .maybeSingle(),
      ),
      // Beside the summary, not instead of it: the same query shape for the
      // other kind, in the same round trip.
      time(
        "quiz_activity",
        supabase
          .from("activities")
          .select(
            "id, status, error_code, updated_at, progress_done, progress_total, live_run_id",
          )
          .eq("source_id", id)
          .eq("kind", "quiz")
          .maybeSingle(),
      ),
      // The third kind, same shape, same round trip. Its pointer is
      // `live_set_run_id`: each kind has its own.
      time(
        "flashcards_activity",
        supabase
          .from("activities")
          .select(
            "id, status, error_code, updated_at, progress_done, progress_total, live_set_run_id",
          )
          .eq("source_id", id)
          .eq("kind", "flashcards")
          .maybeSingle(),
      ),
    ]);

  if (!source) notFound();

  // A stuck source: `pending` past two minutes, so not an upload still arriving (23 Nov 2026, Sam). ONLY here, and only for the source somebody opened, is the
  // question "is the file in storage?" asked (one Storage list, `lib/source-file.ts`): it is never asked for a normal source or for a row in a list. The answer
  // decides which sentence is true: "Your file is uploaded and safe" if it is up, "The connection dropped" if it never arrived.
  if (isStuck(source.status, source.created_at)) {
    const file = await sourceFileState(source, async (folder, name) => {
      const { data, error } = await supabase.storage.from("sources").list(folder, { search: name, limit: 10 });
      return { data, error };
    });
    return (
      <div className="min-h-0 flex-1 overflow-y-auto rounded-18 bg-bg-white-0">
        <UnfinishedSource sourceId={source.id} kind={source.kind} hasParts={Boolean(source.has_parts)} file={file} />
      </div>
    );
  }

  // A document whose extraction went silent for four minutes (5 Dec 2026): it is `processing`, so the pending check above does not see it. All that is known is that it stopped,
  // so the screen says that and offers Try again, which resumes from the page it reached (the function refuses it if a run is really going).
  if (source.kind === "document" && !source.has_parts && isStalled(source.status, source.updated_at)) {
    return (
      <div className="min-h-0 flex-1 overflow-y-auto rounded-18 bg-bg-white-0">
        <UnfinishedSource sourceId={source.id} kind={source.kind} hasParts={false} stopped />
      </div>
    );
  }

  // Both of these depend on the batch above but not on each other, so they go
  // together rather than one after the other.
  //
  // The URL is signed even when the opening view is Text. It is a string, not
  // the file — signing costs one in-region call and nothing crosses the slow
  // link — and having it here means switching to Document is instant instead
  // of a Lagos-to-London round trip to learn something the server already knew.
  const liveRunId = quizActivity?.live_run_id ?? null;
  const flashcardsLiveRunId = flashcardsActivity?.live_set_run_id ?? null;
  const [{ data: signed }, { data: summary }, { data: quizRows }, { data: quizHead }, { data: openAttempt }, { data: finishedAttempt }, { data: flashcardsHead }, { data: transcript }, { data: thumb }] = await Promise.all(
  [
    // A document's URL goes to pdf.js; an audio file's goes to the player. The page decides which below, by kind.
    // An audio source whose original is not (yet) there has nothing to sign: the player says so (OriginalNotice) and the rest still works.
    // A pasted text has no file to show (its stored object is the text itself), so nothing is signed for it.
    source.storage_path &&
    !source.has_parts &&
    (source.kind === "document" || (isTimedKind(source.kind) && (source.original_state === null || source.original_state === "ready")))
      ? time(
          "sign",
          supabase.storage
            .from("sources")
            .createSignedUrl(source.storage_path, 60 * 60),
        )
      : Promise.resolve({ data: null }),
    activity
      ? time(
          "summary",
          supabase
            .from("summaries")
            .select("overview, sections")
            .eq("activity_id", activity.id)
            .maybeSingle(),
        )
      : Promise.resolve({ data: null }),
    // The quiz the reader can take, in the same round trip as the rest: questions
    // for the live run, its title, and an unfinished attempt with its answers
    // embedded. A reload mid-quiz resumes from these.
    liveRunId
      ? time(
          "quiz_questions",
          supabase
            .from("quiz_questions")
            .select("id, position, kind, stem, options, correct_option, explanation, evidence, cite")
            .eq("run_id", liveRunId)
            .order("position"),
        )
      : Promise.resolve({ data: null }),
    liveRunId
      ? time(
          "quiz_title",
          supabase.from("quizzes").select("title").eq("run_id", liveRunId).maybeSingle(),
        )
      : Promise.resolve({ data: null }),
    liveRunId
      ? time(
          "quiz_attempt",
          supabase
            .from("quiz_attempts")
            .select("id, quiz_answers(question_id, chosen)")
            .eq("run_id", liveRunId)
            .is("finished_at", null)
            .order("started_at", { ascending: false })
            .limit(1)
            .maybeSingle(),
        )
      : Promise.resolve({ data: null }),
    // The LATEST finished attempt, which reopening a taken quiz shows. Older ones
    // stay in the table and are not shown.
    liveRunId
      ? time(
          "quiz_finished_attempt",
          supabase
            .from("quiz_attempts")
            .select("id, finished_at, quiz_answers(question_id, chosen)")
            .eq("run_id", liveRunId)
            .not("finished_at", "is", null)
            .order("finished_at", { ascending: false })
            .limit(1)
            .maybeSingle(),
        )
      : Promise.resolve({ data: null }),
    // The name of the deck that exists now: the next deck is named to avoid it
    // ("... (2)" for a same-day repeat). Same round trip as the rest.
    flashcardsLiveRunId
      ? time(
          "flashcards_title",
          supabase
            .from("flashcard_sets")
            .select("title")
            .eq("run_id", flashcardsLiveRunId)
            .maybeSingle(),
        )
      : Promise.resolve({ data: null }),
    // An audio source's words and chapters, in the same round trip as the rest.
    isTimedKind(source.kind)
      ? time(
          "transcript",
          supabase.from("transcripts").select("segments, chapters, status, generation_runs(chapters_outcome)").eq("source_id", id).maybeSingle(),
        )
      : Promise.resolve({ data: null }),
    // A video's thumbnail, signed in the same round trip. It is a string, not the picture: a few kilobytes cross the slow link when the
    // browser draws it, and the video itself is not on the server at all.
    source.kind === "video" && source.thumbnail_path
      ? time("thumbnail", supabase.storage.from("sources").createSignedUrl(source.thumbnail_path, 60 * 60))
      : Promise.resolve({ data: null }),
  ]);

  if (process.env.NODE_ENV === "development") {
    const chars = (pages ?? []).reduce((n, p) => n + (p.text?.length ?? 0), 0);
    console.log(
      `[page] /sources/${id} — ${format()} | ${pages?.length ?? 0} pages, ` +
        `${(chars / 1024).toFixed(1)} KB of text | opening view: ${view}`,
    );
  }

  const quizInitial: QuizRowState = quizActivity
    ? {
        status: quizActivity.status as QuizRowState["status"],
        errorCode: quizActivity.error_code ?? null,
        updatedAt: quizActivity.updated_at ?? null,
        progressDone: quizActivity.progress_done ?? 0,
        progressTotal: quizActivity.progress_total ?? 0,
        liveRunId: quizActivity.live_run_id ?? null,
      }
    : { status: "none", errorCode: null, updatedAt: null, progressDone: 0, progressTotal: 0, liveRunId: null };

  const quizTake: QuizTakeData | null =
    liveRunId && quizActivity
      ? {
          runId: liveRunId,
          activityId: quizActivity.id,
          title: quizHead?.title ?? "",
          questions: (quizRows ?? [])
            .map((r) => parseQuestion(r as Record<string, unknown>, mediaNoun(source.kind) !== null))
            .filter((q): q is NonNullable<typeof q> => q !== null),
          attempt: openAttempt
            ? {
                id: openAttempt.id as string,
                answers: ((openAttempt.quiz_answers ?? []) as { question_id: string; chosen: string }[]).map(
                  (a) => ({ questionId: a.question_id, chosen: a.chosen }),
                ),
              }
            : null,
          finished: finishedAttempt
            ? {
                id: finishedAttempt.id as string,
                finishedAt: (finishedAttempt.finished_at as string | null) ?? null,
                answers: ((finishedAttempt.quiz_answers ?? []) as { question_id: string; chosen: string }[]).map(
                  (a) => ({ questionId: a.question_id, chosen: a.chosen }),
                ),
              }
            : null,
        }
      : null;

  // "This document" and the document's own sections, from the same index the
  // reader shows. Computed here, where the pages already are, and sent as data.
  const indexEntries = buildIndex(
    source.outline,
    (pages ?? []).map((p) => ({ page: p.page, text: p.text ?? "", headings: parseHeadings(p.headings) })),
  ).entries;
  // Timed media is quizzed as a whole, named in its own noun: no pages, no headings, no chapters as scope (not ruled).
  const noun = mediaNoun(source.kind);
  // The part the reader picked ("Select Part"), or null for the whole file. The picker names the stretch when there is one, so the picker
  // and the range on the player can never disagree about what is being generated from. A document has no range.
  const pickedPart = noun ? rangeFromColumns(source.range_start_ms, source.range_end_ms) : null;
  const topics = noun ? mediaTopics(noun, pickedPart) : topicOptions(indexEntries, source.page_count);

  const flashcardsInitial: FlashcardRowState = flashcardsActivity
    ? {
        status: flashcardsActivity.status as FlashcardRowState["status"],
        errorCode: flashcardsActivity.error_code ?? null,
        updatedAt: flashcardsActivity.updated_at ?? null,
        progressDone: flashcardsActivity.progress_done ?? 0,
        progressTotal: flashcardsActivity.progress_total ?? 0,
        liveRunId: flashcardsActivity.live_set_run_id ?? null,
      }
    : { status: "none", errorCode: null, updatedAt: null, progressDone: 0, progressTotal: 0, liveRunId: null };

  return (
    <SourceBody
          title={source.title}
          pageCount={source.page_count}
          pdfUrl={source.kind === "document" && !source.has_parts ? (signed?.signedUrl ?? null) : null}
          numberedParts={Boolean(source.has_parts)}
          sourceKind={source.kind}
          media={
            isTimedKind(source.kind) ? (
              <MediaReaderLive
                sourceId={source.id}
                appliedRange={pickedPart}
                // The same shape the Library hands its confirm, so the dialog names exactly what a Library delete would: the activities that
                // exist, and the transcript, which is not an activity.
                deleteSubject={{
                  id: source.id,
                  kind: source.kind,
                  title: source.title,
                  size_bytes: (source.size_bytes as number | null) ?? null,
                  created_at: source.created_at,
                  activities: [
                    ...(activity ? [{ kind: "summary" }] : []),
                    ...(quizActivity ? [{ kind: "quiz" }] : []),
                    ...(flashcardsActivity ? [{ kind: "flashcards" }] : []),
                  ],
                  has_transcript: Boolean(transcript),
                }}
                pending={isTranscriptPending(transcript?.status, source.status)}
                audioUrl={signed?.signedUrl ?? null}
                durationMs={source.duration_ms ?? null}
                segments={readSegments(transcript?.segments)}
                chapters={readChapterList(transcript?.chapters)}
                chaptersOutcome={readChaptersOutcome(transcript?.generation_runs)}
                noun={noun ?? "audio"}
                video={
                  source.kind === "video"
                    ? {
                        poster: thumb?.signedUrl ?? null,
                        sizeBytes: (source.size_bytes as number | null) ?? null,
                        copyState: (source.original_state as OriginalState) ?? null,
                      }
                    : undefined
                }
                // A video's sound file is not what is wrong when the picture is not here; the picture's own control says what is true, and
                // repairs the sound when the file is chosen again (`VideoChooser`). Audio is unchanged.
                notice={
                  source.original_state && source.kind !== "video" ? (
                    <OriginalNotice
                      sourceId={source.id}
                      state={source.original_state}
                      stateAt={source.original_state_at ?? null}
                      originalBytes={(source.size_bytes as number | null) ?? null}
                    />
                  ) : undefined
                }
              />
            ) : undefined
          }
          initialMade={[
            ...(activity ? ["summary" as const] : []),
            ...(showsInHistory(quizInitial) ? ["quiz" as const] : []),
            ...(showsFlashcardsInHistory(flashcardsInitial) ? ["flashcards" as const] : []),
          ]}
          initialView={view}
      pages={(pages ?? []).map((p) => ({ page: p.page, text: p.text ?? "", headings: parseHeadings(p.headings) }))}
      outline={source.outline}
      /* Rendered once and placed by breakpoint — the right panel at xl and
         up, a sheet over the document below. Two instances would be two
         Realtime subscriptions to the same row. */
      summary={
        <SummaryPanel
          sourceId={source.id}
          sourceStatus={source.status}
          sourceError={source.error_message}
          sourceUpdatedAt={source.updated_at}
          pageCount={source.page_count}
          sourceKind={source.kind}
          sourceTitle={source.title}
          quizInitial={quizInitial}
          quizTake={quizTake}
          topics={topics}
          flashcardsTitle={flashcardsHead?.title ?? null}
          flashcardsInitial={flashcardsInitial}
          initial={{
            status: activity
              ? (activity.status as SummaryState["status"])
              : "none",
            errorCode: activity?.error_code ?? null,
            errorMessage: activity?.error_message ?? null,
            updatedAt: activity?.updated_at ?? null,
            progressDone: activity?.progress_done ?? 0,
            progressTotal: activity?.progress_total ?? 0,
            phase: (activity?.phase as SummaryState["phase"]) ?? null,
            phasePages: activity?.phase_pages ?? [],
            overview: summary?.overview ?? "",
            sections: ((summary?.sections ?? []) as Section[]) ?? [],
          }}
        />
      }
    />
  );
}

/** jsonb in, a known shape out: anything that is not a usable line or chapter is dropped, never guessed at. */
function readSegments(raw: unknown): MediaSegment[] {
  if (!Array.isArray(raw)) return [];
  const out: MediaSegment[] = [];
  for (const s of raw) {
    const r = s as Record<string, unknown> | null;
    if (r && typeof r.text === "string" && typeof r.start_ms === "number" && typeof r.end_ms === "number") {
      out.push({ id: typeof r.id === "number" ? r.id : out.length, text: r.text, start_ms: r.start_ms, end_ms: r.end_ms });
    }
  }
  return out;
}

function readChapterList(raw: unknown): MediaChapter[] | null {
  if (!Array.isArray(raw)) return null;
  const out: MediaChapter[] = [];
  for (const c of raw) {
    const r = c as Record<string, unknown> | null;
    if (
      r && typeof r.title === "string" && typeof r.description === "string" &&
      typeof r.start_ms === "number" && typeof r.end_ms === "number"
    ) {
      out.push({ title: r.title, description: r.description, start_ms: r.start_ms, end_ms: r.end_ms });
    }
  }
  // `[]` is the run's own "asked, and found nothing to divide" and is kept as `[]`. A non-empty list that yields nothing readable is a stored value we
  // cannot trust, not a judgement by the model, so it is null (the failure wording) and never "found nothing".
  if (raw.length > 0 && out.length === 0) return null;
  return out;
}
