import { isFailed, isStuck } from "@/lib/stuck-source";
import Link from "next/link";
import { LinkBox } from "@/components/LinkBox";
import { SampleNudge } from "@/components/SampleNudge";
import { SourceBox } from "@/components/SourceBox";
import { SourceCard, type Activity } from "@/components/SourceCard";
import { cardKind, formatBytes, formatSourceDate } from "@/lib/source-format";
import { createClient } from "@/lib/supabase/server";
import { shouldOfferSample } from "@/lib/sample";
import { signThumbnails } from "@/lib/thumbnails";

export const metadata = { title: "Home — Grasp" };

/** The dashboard shows a snippet, not the whole Library. Three is the row. */
const SNIPPET_SIZE = 3;

/** activities.kind is lower case in the database; the chips are the design's. */
const ACTIVITY_LABELS: Record<string, Activity> = {
  summary: "Summary",
  quiz: "Quiz",
  flashcards: "Flashcards",
  transcript: "Transcript",
};

/**
 * The first-run dashboard, from "First run — dashboard" (5629:8817).
 *
 * Every string here is the design's, apart from the unavailable labels, which
 * are mine.
 *
 * All three boxes open the New source screen with their own tab already active
 * (Documents, Audio & video, Record). Only the link field has nothing behind it
 * (links are a later phase), so it alone is dimmed and labelled. A "Not
 * available yet" must be TRUE: it was on Audio & video and Record for weeks
 * after both worked, and that is removed (the dead-promises rule, 11 Nov 2026).
 *
 * The Library snippet below them is what stops a document disappearing. Until
 * it existed the only route to an existing source was the sidebar's five most
 * recent, so a sixth upload took the first one out of reach of the whole app.
 * It is absent on a first run rather than showing an empty frame, which is the
 * same call the sidebar's Recent section makes.
 *
 * Below 640px this is "Home — Mobile · 1 · Home" (5718:3731): the heading
 * drops to Cal Sans/2XL, the copy runs as one paragraph rather than two lines,
 * and the three source tiles hold one row across the full width.
 *
 * The mobile frame also draws Library and Recent sections full of file cards.
 * Those are Phase 4 — the lists, the history pages and the delete cascade are
 * not built on any screen size — so what is here is still the first-run
 * dashboard, laid out for a phone.
 */
export default async function HomePage() {
  const supabase = await createClient();

  // One round trip, not two: PostgREST embeds the activities through the
  // foreign key, so the chips arrive with the cards. RLS scopes both.
  const { data: recent } = await supabase
    .from("sources")
    .select("id, kind, title, status, size_bytes, created_at, thumbnail_path, activities(kind)")
    .order("created_at", { ascending: false })
    .limit(SNIPPET_SIZE);

  const sources = recent ?? [];
  const thumbnails = await signThumbnails(supabase, sources);

  return (
    <div className="min-h-0 flex-1 overflow-y-auto rounded-18 bg-bg-white-0">
      <div className="flex flex-col items-center px-4 py-5 sm:px-6 sm:py-20">
      <h1 className="text-center text-cal-2xl font-display tracking-[-0.28px] text-text-strong-950 sm:text-display sm:tracking-normal">
        What do you want to learn?
      </h1>
      {/* The frame reads 16/26; body-large is 16/24, the nearest real step.
          Flagged — 26 is not a leading the ramp has, and 18/26 is already
          quarantined for the same reason. */}
      <p className="mt-2.5 text-center text-body-large text-text-sub-600 sm:mt-4">
        Drop in a PDF, a recording or a link.{" "}
        {/* Two lines on desktop, one flowing paragraph on a phone. */}
        <br className="hidden sm:inline" />
        Grasp turns it into summaries, quizzes and flashcards.
      </p>

      <div className="mt-7 flex w-full items-stretch gap-2 sm:mt-12 sm:w-auto sm:flex-wrap sm:justify-center sm:gap-source-card-gap">
        <SourceBox
          icon="cloud-upload"
          title="Documents"
          formats="PDF, DOCX, TXT"
          href="/upload"
        />
        <SourceBox
          icon="play-list"
          title="Audio &amp; video"
          formats="MP3, MP4, MOV, WAV"
          href="/upload?tab=audio"
        />
        <SourceBox
          icon="mic-02"
          title="Record"
          formats="A class, a meeting, a call"
          href="/upload?tab=record"
        />
      </div>

      <p className="mt-3 text-small text-text-sub-600 sm:mt-10 sm:text-caption">
        or
      </p>

      {/* The link row, from `Home dashboard link detected` (14 Nov 2026): paste an address, see the page, add it. The same component as the fourth New source tab. */}
      <div className="mt-3 flex w-full justify-center sm:mt-4">
        <LinkBox />
      </div>

        {/* WHILE THE PERSON HAS NO SOURCES AT ALL (`lib/sample.ts`): the offer of the sample, under a hairline where the Library goes once there is one. Delete everything and it is back. */}
        {shouldOfferSample(sources.length) ? (
          <div className="mt-10 flex w-full max-w-[1080px] flex-col items-center border-t border-stroke-soft-200 pt-10 sm:mt-16 sm:pt-16">
            <SampleNudge />
          </div>
        ) : null}

        {sources.length > 0 ? (
          <section className="mt-10 w-full max-w-[1080px] sm:mt-16">
            <div className="flex items-center gap-5">
              <h2 className="flex-1 text-onest-medium-lg text-text-strong-950">
                Library
              </h2>
              <Link
                href="/library"
                className="text-body text-text-sub-600 transition-colors hover:text-text-strong-950"
              >
                Show More...
              </Link>
            </div>

            {/* Three across on desktop, one per row on a phone, per the Mobile
                section of CLAUDE.md. */}
            <div className="mt-5 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {sources.map((source) => (
                <SourceCard
                  key={source.id}
                  href={`/sources/${source.id}`}
                  kind={cardKind(source.kind)}
                  name={source.title}
                  thumbnail={thumbnails.get(source.id) ?? null}
                  size={formatBytes(source.size_bytes)}
                  date={formatSourceDate(source.created_at)}
                  stuck={isStuck(source.status, source.created_at)}
                  failed={isFailed(source.status)}
                  activities={(source.activities ?? [])
                    .map((a: { kind: string }) => ACTIVITY_LABELS[a.kind])
                    .filter(Boolean)}
                />
              ))}
            </div>
          </section>
        ) : null}
      </div>
    </div>
  );
}
