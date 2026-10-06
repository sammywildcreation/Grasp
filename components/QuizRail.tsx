"use client";

import { useEffect, useRef } from "react";
import { Icon } from "./Icon";
import { QUIZ_TAKE_COPY, type RailState } from "@/lib/quiz-take";

/**
 * The progress rail, from `422:3461`: one circle per question in a light card,
 * answered ones filled and joined by a line, the rest numbered outlines. A wrong
 * answer is a ✕ circle where a right one is a ✓.
 *
 * **The streak badge sits on the card's top edge and overlaps it**, and is shown
 * only when the CURRENT run of correct answers is two or more (Sam's ruling, 5 Oct
 * 2026): a badge reading "3X" on a broken run is praise that was true of the past.
 *
 * Twenty questions do not fit 416px, so the rail scrolls sideways and keeps the
 * question on screen in view. Each circle carries its state in words for a screen
 * reader; the glyph and the colour are not the only carriers.
 */
export function QuizRail({
  states,
  streak,
  onSelect,
}: {
  states: RailState[];
  /** Zero or one hides the badge; the caller passes the current run. */
  streak: number;
  /** In a review the circles are how the reader moves between questions. */
  onSelect?: (index: number) => void;
}) {
  const scroller = useRef<HTMLOListElement>(null);
  const current = states.findIndex((s) => s === "current");

  useEffect(() => {
    const box = scroller.current;
    if (!box || current < 0) return;
    const el = box.children[current] as HTMLElement | undefined;
    if (!el) return;
    // Scroll the rail itself, not the page: scrollIntoView would move both.
    box.scrollTo({ left: el.offsetLeft - box.clientWidth / 2 + el.offsetWidth / 2, behavior: "smooth" });
  }, [current, states.length]);

  return (
    <div className="relative rounded-14 bg-bg-weak-50 p-1.5 pt-4">
      {streak >= 2 ? (
        <span className="absolute -top-3 left-4 z-10 inline-flex items-center gap-1 rounded-full bg-fill-primary px-3 py-1 text-ui-label text-text-on-primary">
          {QUIZ_TAKE_COPY.streak(streak)}
          <span aria-hidden="true">🔥</span>
        </span>
      ) : null}

      <ol
        ref={scroller}
        aria-label="Progress"
        className="flex items-center overflow-x-auto rounded-12 bg-bg-white-0 px-3 py-2.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {states.map((state, i) => {
          const done = state === "correct" || state === "wrong";
          const previousDone = i > 0 && (states[i - 1] === "correct" || states[i - 1] === "wrong");
          return (
            <li key={i} className="flex shrink-0 items-center">
              {i > 0 ? (
                <span
                  aria-hidden="true"
                  className={`h-0.5 w-5 ${previousDone && done ? "bg-orange-500" : previousDone ? "bg-orange-500/40" : "bg-stroke-soft-200"}`}
                />
              ) : null}
              {(() => {
                const circle = (
                  <>
                    {done ? (
                      <>
                        <Icon name={state === "correct" ? "check" : "cancel-01"} className="size-4.5" />
                        <span className="sr-only">
                          {`Question ${i + 1}: ${state === "correct" ? "correct" : "wrong"}`}
                        </span>
                      </>
                    ) : (
                      <>
                        <span aria-hidden="true">{i + 1}</span>
                        <span className="sr-only">{`Question ${i + 1}${state === "current" ? ", current" : ""}`}</span>
                      </>
                    )}
                  </>
                );
                const look = `flex size-9.25 items-center justify-center rounded-full text-ui-label ${
                  done
                    ? "bg-fill-primary text-text-on-primary"
                    : state === "current"
                      ? "border-2 border-orange-500 bg-bg-weak-50 text-text-strong-950"
                      : "bg-bg-weak-50 text-text-sub-600"
                }`;
                return onSelect ? (
                  <button
                    type="button"
                    onClick={() => onSelect(i)}
                    aria-current={state === "current" ? "step" : undefined}
                    className={`${look} transition-opacity hover:opacity-80`}
                  >
                    {circle}
                  </button>
                ) : (
                  <span aria-current={state === "current" ? "step" : undefined} className={look}>
                    {circle}
                  </span>
                );
              })()}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
