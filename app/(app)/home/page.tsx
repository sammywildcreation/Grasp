import { Chip } from "@/components/Chip";
import { Icon } from "@/components/Icon";
import { Notice } from "@/components/Notice";
import { SourceBox } from "@/components/SourceBox";

export const metadata = { title: "Home — Grasp" };

/**
 * The first-run dashboard, from "First run — dashboard" (5629:8817).
 *
 * Every string here is the design's, apart from the unavailable labels, which
 * are mine.
 *
 * Documents goes to the upload screen. Audio & video, Record and the link
 * field have nothing behind them until later phases, so they are dimmed and
 * labelled rather than left looking identical to the one that works.
 *
 * Below 640px this is "Home — Mobile · 1 · Home" (5718:3731): the heading
 * drops to 28/32, the copy runs as one paragraph rather than two lines, and
 * the three source tiles hold one row across the full width.
 *
 * The mobile frame also draws Library and Recent sections full of file cards.
 * Those are Phase 4 — the lists, the history pages and the delete cascade are
 * not built on any screen size — so what is here is still the first-run
 * dashboard, laid out for a phone.
 */
export default function HomePage() {
  return (
    <div className="min-h-0 flex-1 overflow-y-auto rounded-18 bg-bg-white-0">
      <div className="flex flex-col items-center px-4 py-5 sm:px-6 sm:py-20">
      {/* 28/32 is not a step on the ten-step ramp — the nearest are page-title
          at 32/40 and section at 24/32, and neither is this. Measured off
          5718:11948 and left as a measured value rather than quietly becoming
          an eleventh step. */}
      <h1 className="text-center text-[28px] leading-8 font-display tracking-[-0.28px] text-text-strong-950 sm:text-display sm:tracking-normal">
        What do you want to learn?
      </h1>
      <p className="mt-2.5 text-center text-body text-text-soft-400 sm:mt-4 sm:text-body-large">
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
        />
        <SourceBox
          icon="mic-02"
          title="Record"
          formats="A class, a meeting, a call"
        />
      </div>

      <p className="mt-3 text-small text-text-soft-400 sm:mt-10 sm:text-caption">
        or
      </p>

      {/* Links are Phase 7. This looks like a field and is not one, so it is
          dimmed and labelled rather than left looking ready to type into. */}
      <div
        aria-disabled="true"
        className="mt-3 flex w-full max-w-[816px] cursor-not-allowed items-center gap-2.5 rounded-14 border border-stroke-soft-200 bg-bg-weak-50 px-2.5 py-2 sm:mt-4 sm:gap-5 sm:rounded-18 sm:border-0 sm:px-5 sm:py-3"
      >
        <span className="flex size-10 shrink-0 items-center justify-center rounded-12 bg-bg-white-0 text-text-soft-400 sm:size-[50px] sm:rounded-14">
          <Icon name="link-05" className="size-6" />
        </span>
        <p className="min-w-0 flex-1 text-body font-light text-text-soft-400 sm:text-body-large">
          Paste a link
        </p>
        <Chip>Not available yet</Chip>
      </div>

        <div className="mt-10 w-full max-w-[516px] sm:mt-16">
          <Notice title="First time here?">
            Open a sample document and watch Grasp turn it into a quiz.
          </Notice>
        </div>
      </div>
    </div>
  );
}
