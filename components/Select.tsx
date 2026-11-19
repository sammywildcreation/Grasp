import type { ReactNode, SelectHTMLAttributes } from "react";
import { Icon } from "./Icon";

/**
 * A select, in the same family as `Input`: `bg/weak-50` ground, no visible
 * border, radius 12, a 2px border that is transparent at rest so nothing moves
 * when it gains focus.
 *
 * **It is a real `<select>`.** The quiz form draws a chevron field, and a
 * listbox built by hand would have to re-implement type-ahead, keyboard paging
 * and — on a phone, where this form is used — the native wheel. A native option
 * can also be `disabled`, which is exactly how a count the text cannot support
 * is shown. The chevron is ours (`appearance-none`) because the native one
 * differs on every platform; it is the same `chevron-down-small` the page
 * select uses.
 *
 * The frame draws the field on a white ground with a hairline border. That
 * hairline measures about 1.2:1 against white, so it is not a visible edge, and
 * `Input` — the ratified text field — already settled the question with a weak
 * ground. The two fields in one form have to match, so this follows `Input`.
 */
export function Select({
  invalid = false,
  helper,
  helperError = false,
  className = "",
  id,
  children,
  ...props
}: {
  invalid?: boolean;
  helper?: ReactNode;
  /**
   * The helper line is a reason the field cannot be used, so it is red (`state/error/text`, the text-weight red; `state/error/base` is
   * for borders and icons and cannot carry 14px text). Unlike `invalid` it leaves the border alone: nothing was entered wrongly.
   */
  helperError?: boolean;
} & SelectHTMLAttributes<HTMLSelectElement>) {
  const helperId = helper && id ? `${id}-helper` : undefined;
  const state = invalid
    ? "border-state-error-base"
    : "border-transparent enabled:hover:bg-bg-soft-200 focus:border-orange-500";

  return (
    <div className="flex flex-col gap-1.5">
      <div className="relative">
        <select
          id={id}
          aria-invalid={invalid || undefined}
          aria-describedby={helperId}
          className={`w-full appearance-none rounded-12 border-2 bg-bg-weak-50 py-3 ps-4 pe-11 text-ui-label font-sans text-text-strong-950 disabled:cursor-not-allowed disabled:text-text-soft-400 ${state} ${className}`}
          {...props}
        >
          {children}
        </select>
        <Icon
          name="chevron-down-small"
          className="pointer-events-none absolute end-3.5 top-1/2 size-5 -translate-y-1/2 text-text-sub-600"
        />
      </div>
      {helper ? (
        <p
          id={helperId}
          className={`text-small font-sans ${
            invalid || helperError ? "text-state-error-text" : "text-text-sub-600"
          }`}
        >
          {helper}
        </p>
      ) : null}
    </div>
  );
}
