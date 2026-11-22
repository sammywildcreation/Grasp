import { Icon } from "./Icon";

/**
 * "Inline error — file too large" (light `5626:7058`, dark `5644:11372`), built 22 Nov 2026: a rounded line under the heading of the picker, with the
 * alert mark and one sentence. **A red line, not a screen** (Sam): the person is still looking at the picker and the next move is another file.
 *
 * It follows the frame's shape (a 44px-high box at radius 12, a 20px mark, Onest Medium 14/20) and not its colours: the frame's ground is
 * `state/error/lighter`, which inverts to a solid block in dark, and its ink is `state/error/base`, which is 3.35:1 and cannot carry 14px text. So the
 * ground is `bg/weak-50` with the error carried on a `state/error/base` border and mark (the rule the inputs and Notice follow) and the ink is
 * `state/error/text`.
 */
export function InlineError({ children }: { children: string }) {
  return (
    <div
      role="alert"
      data-inline-error
      className="flex max-w-full items-center gap-2.5 rounded-12 border border-state-error-base bg-bg-weak-50 px-3.5 py-2.5 text-onest-medium-xs text-state-error-text"
    >
      <Icon name="alert-01" className="size-5 shrink-0 text-state-error-base" />
      <span className="min-w-0 break-words">{children}</span>
    </div>
  );
}
