import { Icon } from "./Icon";
import type { OptionState } from "@/lib/quiz-take";

/**
 * One answer option, from `422:3461` / `422:4411` / `422:4097`.
 *
 * Every state is carried by a **border and a mark**, never by colour alone and never
 * by the frame's tinted fills: the state "lighter" tokens invert to a saturated block in dark
 * (the trap this file has hit twice), so the ground stays `bg/weak-50` and the
 * state is a 2px border plus a ✓ or ✕ disc.
 *
 *   idle            weak ground; hover is the ratified hover token
 *   chosen-correct  solid green border, ✓
 *   chosen-wrong    solid red border, ✕
 *   missed-answer   DASHED green border, ✓ — "this was the answer", not "you picked it"
 *   inactive        weak ground, no hover: the question has been answered
 *
 * A radio in a radiogroup: choosing grades the question, and the answer is final,
 * so once a state other than idle is showing the options stop reacting.
 */
export function QuizOption({
  text,
  state,
  onChoose,
}: {
  text: string;
  state: OptionState;
  onChoose?: () => void;
}) {
  const answered = state !== "idle";
  const ring =
    state === "chosen-correct"
      ? "border-state-success-base"
      : state === "chosen-wrong"
        ? "border-state-error-base"
        : state === "missed-answer"
          ? "border-dashed border-state-success-base"
          : "border-transparent";

  return (
    <button
      type="button"
      role="radio"
      aria-checked={state === "chosen-correct" || state === "chosen-wrong"}
      aria-disabled={answered || undefined}
      onClick={answered ? undefined : onChoose}
      className={`flex w-full items-center gap-3 rounded-14 border-2 bg-bg-weak-50 px-4 py-4 text-left text-body text-text-strong-950 transition-colors ${ring} ${
        answered ? "cursor-default" : "hover:bg-bg-soft-200"
      }`}
    >
      <span className="min-w-0 flex-1">{text}</span>
      {state === "chosen-correct" || state === "missed-answer" ? (
        <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-state-success-base text-bg-white-0">
          <Icon name="check" className="size-3.5" />
          <span className="sr-only">{state === "missed-answer" ? "The correct answer" : "Correct"}</span>
        </span>
      ) : null}
      {state === "chosen-wrong" ? (
        <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-state-error-base text-bg-white-0">
          <Icon name="cancel-01" className="size-3" />
          <span className="sr-only">Wrong</span>
        </span>
      ) : null}
    </button>
  );
}
