import type { ReactNode } from "react";

/**
 * Inline notice.
 *
 * The design draws some notices on a state "lighter" ground — the
 * "Only 40 of 192 pages loaded" panel sits on state/error/lighter. That token
 * inverts to full-strength #fb3748 in dark, so a gentle tint becomes a
 * saturated block. CLAUDE.md prescribes the alternative and this is it:
 * bg/weak-50 with a 3px orange left border, which behaves in both themes.
 *
 * The same pattern is already used inside the design itself — the "Tab order"
 * note on "Focus states and keyboard order" is drawn exactly this way.
 */
export function Notice({
  title,
  children,
}: {
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className="rounded-14 border-l-[3px] border-orange-500 bg-bg-weak-50 px-5 py-4">
      <p className="text-ui-label font-sans text-text-strong-950">{title}</p>
      {children ? (
        <div className="mt-1 text-small font-sans text-text-sub-600">
          {children}
        </div>
      ) : null}
    </div>
  );
}
