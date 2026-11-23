import { Button } from "./Button";
import { Icon } from "./Icon";

/**
 * The Document view's notice for a PDF that did not load completely (23 Nov 2026): "Inline error — document truncated" (light `5629:6990`, dark
 * `5644:12946`). Its words come from `lib/pdf-load.ts`; this only draws them.
 *
 * Follows the other inline errors, not the frame's colours (Sam's ruling, a divergence for the frame to catch up with): the frame's ground is
 * `state/error/lighter`, which inverts to a solid block in dark, and its 16px heading is `state/error/base` at 3.35:1. So the ground is `bg/weak-50`, the
 * error is carried on a `state/error/base` border and mark, and the heading is the text-weight red (`state/error/text`).
 *
 * The frame's button carries `upload-square-01`. That glyph is not exported (icons come from Figma by node id, never drawn here), so the button is its
 * label alone until it is.
 */
export function PdfLoadNotice({
  title,
  body,
  action,
  busy = false,
  onAction,
}: {
  title: string;
  body?: string;
  action: string;
  busy?: boolean;
  onAction?: () => void;
}) {
  return (
    <div
      role="alert"
      data-pdf-notice
      className="flex w-full max-w-full flex-col items-start gap-3 rounded-12 border border-state-error-base bg-bg-weak-50 p-4 sm:p-4.5"
    >
      <div className="flex w-full min-w-0 flex-col gap-1.5">
        <p className="flex items-start gap-2.5 text-onest-semibold-sm text-state-error-text">
          <Icon name="alert-01" className="mt-0.5 size-5 shrink-0 text-state-error-base" />
          <span className="min-w-0 break-words">{title}</span>
        </p>
        {body ? <p className="pl-7.5 text-small text-text-sub-600">{body}</p> : null}
      </div>
      <Button variant="primary" onClick={onAction} disabled={busy} aria-busy={busy || undefined}>
        {action}
      </Button>
    </div>
  );
}

/**
 * While the PDF loads: page-shaped blocks and no words (Sam: nobody drew this state and a skeleton needs no copy). Two pages, because the real
 * count is not known yet. Decorative, so hidden from assistive tech; the busy state is on the container that holds them.
 */
export function PdfSkeleton() {
  return (
    <div aria-hidden="true" data-pdf-skeleton className="flex w-full flex-col items-center gap-6">
      {[0, 1].map((i) => (
        <div key={i} className="aspect-[1/1.414] w-full max-w-3xl rounded-6 bg-bg-soft-200 motion-safe:animate-pulse" />
      ))}
    </div>
  );
}
