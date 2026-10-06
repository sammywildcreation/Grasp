import Image from "next/image";
import { progressPercent, type GeneratingCopy } from "@/lib/generation-view";

/**
 * The generating screen, shared by the quiz and the flashcards (6 Oct 2026; it
 * was `QuizGenerating`). Each supplies its own words as `copy`; the bar, the count
 * line, the stalled note and Cancel are one component, so a fix reaches both.
 *
 * "Generating Your Quiz", from 380:14164 with the progress count (5898:7756) and
 * Cancel (5898:7757) added to the frame on 5 Oct 2026, and "Generating Your
 * Flashcards" (380:17142, with 5944:7332 and 5944:7333), which draw the same screen.
 *
 * **This is the exact shape that cost a week on the summary.** An indeterminate
 * bar with no numbers is why seven generations were started on one document. So
 * the bar is questions written out of questions asked for — the one number the
 * server already knows — the line under it says so in words, and there is a
 * Cancel that really stops the run. A run that cannot be stopped gets reloaded,
 * and a reload is how the duplicates started.
 *
 * The subtitle is not status. It says what is being done and that leaving the page
 * does not stop it, which is true: the worker keeps going.
 *
 * The blob is exported from the frame (public/illustrations), light and dark,
 * not redrawn. It is static: a loop that moves for as long as a run takes would have to be pausable,
 * and the bar and the count already say the thing is alive.
 *
 * The frame draws the subtitle and the count in a soft grey; they are
 * `text/sub-600` here, which is what body copy uses everywhere, for contrast.
 */
export function GeneratingPanel({
  copy,
  done,
  total,
  stalled,
  cancelling,
  onCancel,
}: {
  copy: GeneratingCopy;
  done: number;
  total: number;
  /** Silent for as long as the server waits before it will take a new request. */
  stalled: boolean;
  cancelling: boolean;
  onCancel?: () => void;
}) {
  const percent = progressPercent(done, total);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-1 flex-col items-center justify-center gap-6 py-6 text-center">
        {/* Two exports, not one: the tile the blob sits on is part of the
            drawing, and the light one is a white square on a dark panel. The
            dark frame has its own. `dark:` follows the class on <html>. */}
        <Image
          src="/illustrations/quiz-generating.png"
          alt=""
          width={149}
          height={149}
          priority
          className="size-37 shrink-0 dark:hidden"
        />
        <Image
          src="/illustrations/quiz-generating-dark.png"
          alt=""
          width={149}
          height={149}
          priority
          className="hidden size-37 shrink-0 dark:block"
        />

        <div className="flex w-full flex-col items-center gap-2">
          <h3 className="text-cal-2xl text-text-strong-950">{copy.heading}</h3>
          <p className="max-w-104 text-body text-text-sub-600">{copy.subtitle}</p>
        </div>

        <div className="flex w-full flex-col items-center gap-2.5">
          <div
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={total}
            aria-valuenow={Math.min(done, total)}
            aria-label={copy.count(done, total)}
            className="h-2 w-full max-w-92.75 overflow-hidden rounded-full bg-bg-weak-50"
          >
            <div
              className="h-full rounded-full bg-orange-500 transition-[width] duration-500"
              style={{ width: `${percent}%` }}
            />
          </div>
          <p className="text-small text-text-sub-600">{copy.count(done, total)}</p>
          {stalled ? (
            <p role="status" className="max-w-92.75 text-small text-text-strong-950">
              {copy.stalled}
            </p>
          ) : null}
        </div>
      </div>

      <div className="flex shrink-0 justify-center pb-1 pt-4">
        {/* A quiet text button, not a Button variant: the frame draws it as plain
            text at the bottom of the panel. 44px tall for a thumb. */}
        <button
          type="button"
          onClick={onCancel}
          disabled={cancelling || !onCancel}
          className="min-h-11 rounded-10 px-4 text-ui-label text-text-sub-600 transition-colors enabled:hover:text-text-strong-950 disabled:cursor-not-allowed disabled:text-text-soft-400"
        >
          {copy.cancel}
        </button>
      </div>
    </div>
  );
}
