"use client";

import { useEffect, useState } from "react";

/**
 * The two things a visitor can try on the landing page: answer one quiz question and turn one flashcard. Both are
 * pictures of the product, not the product: nothing is sent and nothing is kept. The content is the sample document's
 * ("Measuring Social Impact"), the same professional subject every demo in Grasp uses.
 */

const OPTIONS = [
  { label: "An output is what changes for people", right: false },
  { label: "An outcome is what changes for people", right: true },
  { label: "They mean the same thing", right: false },
];

export function LandingQuizDemo() {
  const [picked, setPicked] = useState<number | null>(null);
  const answered = picked !== null;

  return (
    <div className="landing-card flex flex-1 flex-col gap-3 bg-bg-white-0 p-5">
      <p className="text-onest-semibold-sm text-text-strong-950">
        What is the difference between an output and an outcome?
      </p>
      <div className="flex flex-col gap-2" role="group" aria-label="Answers">
        {OPTIONS.map((option, i) => {
          const showRight = answered && option.right;
          const showWrong = answered && picked === i && !option.right;
          return (
            <button
              key={option.label}
              type="button"
              onClick={() => setPicked(i)}
              aria-pressed={picked === i}
              className={
                "flex cursor-pointer items-center justify-between gap-3 rounded-12 border px-4 py-3 text-left text-ui-label transition-colors " +
                (showRight
                  ? "border-state-success-base bg-bg-weak-50 text-text-strong-950"
                  : showWrong
                    ? "border-stroke-sub-300 bg-bg-white-0 text-text-sub-600 line-through"
                    : "border-stroke-soft-200 bg-bg-white-0 text-text-strong-950 hover:bg-hover-weak")
              }
            >
              <span>{option.label}</span>
              {showRight ? (
                <span className="shrink-0 text-caption font-semibold text-state-success-text no-underline">
                  Correct, page 1
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
      <p className="text-small text-text-sub-600" aria-live="polite">
        {!answered
          ? "Pick an answer."
          : OPTIONS[picked].right
            ? "Right. The passage is on page 1."
            : "Not this one. The answer and its page are marked."}
      </p>
    </div>
  );
}

const RATINGS = ["1 min", "10 min", "1 day", "2 days"];

export function LandingFlashcardDemo() {
  const [face, setFace] = useState<"front" | "back">("front");
  const turned = face === "back";

  return (
    <button
      type="button"
      onClick={() => setFace(turned ? "front" : "back")}
      aria-label={turned ? "Show the question" : "Show the answer"}
      className="flip-scene landing-card block min-h-[240px] w-full flex-1 cursor-pointer text-left"
    >
      <span className="flip-inner grid h-full" data-face={face}>
        <span className="flip-face flip-face-front landing-card col-start-1 row-start-1 flex flex-col overflow-hidden bg-bg-white-0">
          <span className="bg-orange-50 px-4 py-2.5 text-center text-caption font-medium text-orange-600">
            Try to answer, then check
          </span>
          <span className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
            <span className="landing-title text-cal-xl text-text-strong-950">
              What does the counterfactual account for?
            </span>
            <span className="text-small text-text-sub-600">Tap to turn the card</span>
          </span>
        </span>
        <span
          className="flip-face flip-face-back landing-card col-start-1 row-start-1 flex flex-col overflow-hidden bg-bg-white-0"
          aria-hidden={!turned}
        >
          <span className="bg-orange-50 px-4 py-2.5 text-center text-caption font-medium text-orange-600">
            Answer
          </span>
          <span className="flex flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
            <span className="landing-title text-cal-xl text-text-strong-950">
              What would have happened anyway.
            </span>
            <span className="flex flex-wrap justify-center gap-1.5">
              {RATINGS.map((r) => (
                <span
                  key={r}
                  className="rounded-full border border-stroke-soft-200 px-3 py-1.5 text-caption font-medium text-text-strong-950"
                >
                  {r}
                </span>
              ))}
            </span>
          </span>
        </span>
      </span>
    </button>
  );
}

/** One question of the FAQ. The answer opens by height (landing.css) and is always in the page, so it can be found and read. */
export function LandingFaqItem({
  question,
  children,
  defaultOpen = false,
}: {
  question: string;
  children: React.ReactNode;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div
      data-reveal="write"
      className="landing-faq border-b border-stroke-sub-300"
      data-open={open ? "true" : "false"}
    >
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className="flex w-full cursor-pointer items-center justify-between gap-5 py-6 text-left"
      >
        <span className="text-onest-semibold-md text-text-strong-950">{question}</span>
        <span
          aria-hidden="true"
          className={
            "grid size-9 shrink-0 place-items-center rounded-full text-onest-medium-md transition-colors " +
            (open ? "bg-fill-primary text-surface-inverse-text" : "bg-bg-weak-50 text-text-strong-950")
          }
        >
          {open ? "–" : "+"}
        </span>
      </button>
      <div>
        <div inert={!open}>
          <p className="max-w-[640px] pb-6 text-body text-text-sub-600">{children}</p>
        </div>
      </div>
    </div>
  );
}

/**
 * A recording's clock, counting up from where the picture starts. It is a picture of a recording, so it only ticks; it stands still
 * for someone who has asked for reduced motion.
 */
export function LandingTimer({ from, className = "" }: { from: number; className?: string }) {
  const [seconds, setSeconds] = useState(from);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = window.setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, []);
  const mm = String(Math.floor(seconds / 60)).padStart(2, "0");
  const ss = String(seconds % 60).padStart(2, "0");
  return <span className={`tabular-nums ${className}`}>{`${mm}:${ss}`}</span>;
}
