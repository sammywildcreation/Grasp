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
 */
export default function HomePage() {
  return (
    <div className="min-h-0 flex-1 overflow-y-auto rounded-18 bg-bg-white-0">
      <div className="flex flex-col items-center px-6 py-20">
      <h1 className="text-center text-display font-display text-text-strong-950">
        What do you want to learn?
      </h1>
      <p className="mt-4 text-center text-body-large text-text-soft-400">
        Drop in a PDF, a recording or a link.
        <br />
        Grasp turns it into summaries, quizzes and flashcards.
      </p>

      <div className="mt-12 flex flex-wrap justify-center gap-source-card-gap">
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

      <p className="mt-10 text-caption text-text-soft-400">or</p>

      {/* Links are Phase 7. This looks like a field and is not one, so it is
          dimmed and labelled rather than left looking ready to type into. */}
      <div
        aria-disabled="true"
        className="mt-4 flex w-full max-w-[816px] cursor-not-allowed items-center gap-5 rounded-18 bg-bg-weak-50 px-5 py-3"
      >
        <span className="flex size-[50px] shrink-0 items-center justify-center rounded-14 bg-bg-white-0 text-text-soft-400">
          <Icon name="link-05" className="size-6" />
        </span>
        <p className="flex-1 text-body-large font-light text-text-soft-400">
          Paste a link
        </p>
        <Chip>Not available yet</Chip>
      </div>

        <div className="mt-16 w-full max-w-[516px]">
          <Notice title="First time here?">
            Open a sample document and watch Grasp turn it into a quiz.
          </Notice>
        </div>
      </div>
    </div>
  );
}
