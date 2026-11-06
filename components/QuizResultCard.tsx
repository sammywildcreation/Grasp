import { PageChip } from "./PageChip";
import { TimeRangeChip } from "./TimeRangeChip";
import { QUIZ_TAKE_COPY } from "@/lib/quiz-take";

/**
 * The card under the options once a question is answered: "Correct Answer" or
 * "Wrong Answer", the page chip, the evidence and the explanation. One anatomy for
 * both (Sam, 5 Oct 2026): the section heading the correct frame used to show is not
 * checkable, and checkable is the whole product.
 *
 * **The evidence must look quoted.** These are the document's own words and the
 * explanation is Grasp's, drawn in the same ink at the same size in the frame, so
 * they read as two equal paragraphs. In the build each evidence sentence is its own
 * quotation — a left rule, curly quotation marks, strong ink — and the explanation
 * under it is plain body copy with no rule. The reader can tell at a glance which
 * words came from the document. That distinction is the product.
 *
 * Ground is `bg/weak-50` with a 2px state border, the title in a text-weight state
 * colour (the base tokens are too light to carry text), never the frame's tint.
 * The page chip is the same control as the summary's citation: it takes the reader
 * to that page.
 *
 * `role="status"`: the result is announced when it appears, since choosing an
 * option otherwise changes nothing a screen reader would notice.
 */
export function QuizResultCard({
  correct,
  page,
  time = null,
  evidence,
  explanation,
}: {
  correct: boolean;
  page: number | null;
  /** A recording's citation: the stretch of audio, as a chip that plays it. Never alongside a page. */
  time?: { startMs: number; endMs: number } | null;
  /** Already collapsed for display (`evidenceLines`). One to three sentences. */
  evidence: string[];
  explanation: string;
}) {
  return (
    <div
      role="status"
      className={`flex flex-col gap-3 rounded-14 border-2 bg-bg-weak-50 p-4 ${
        correct ? "border-state-success-base" : "border-state-error-base"
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <h4
          className={`text-cal-lg ${correct ? "text-state-success-text" : "text-state-error-text"}`}
        >
          {correct ? QUIZ_TAKE_COPY.correctTitle : QUIZ_TAKE_COPY.wrongTitle}
        </h4>
        {page !== null ? <PageChip page={page} /> : time ? <TimeRangeChip startMs={time.startMs} endMs={time.endMs} /> : null}
      </div>

      {evidence.length > 0 ? (
        <div className="flex flex-col gap-2">
          {evidence.map((sentence, i) => (
            <blockquote
              key={i}
              className={`border-l-[3px] ps-3 text-small text-text-strong-950 ${
                correct ? "border-state-success-base" : "border-state-error-base"
              }`}
            >
              &ldquo;{sentence}&rdquo;
            </blockquote>
          ))}
        </div>
      ) : null}

      {explanation ? <p className="text-small text-text-sub-600">{explanation}</p> : null}
    </div>
  );
}
