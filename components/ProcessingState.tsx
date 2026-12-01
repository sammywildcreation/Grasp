/**
 * Processing, from "Document upload — processing".
 *
 * A title, a status line and a track. The track is drawn empty in the frame —
 * bg/weak-50 the whole way across, with no fill colour specified.
 *
 * THREE STATES OF THE TRACK (1 Dec 2026). With a `value` it is a real percentage and the fill is that wide (squeezing, uploading). With NO value it is
 * INDETERMINATE: a segment that travels along the track, because an empty track reads as nought per cent and stuck, which is the thing this replaced.
 * Under `prefers-reduced-motion` the segment does not travel: the whole fill sits at a low strength, which says "working" and not "a number".
 * `showPercent` puts the number where the status line goes (the upload, where a sentence would have to be invented and the number says it all).
 *
 * The track was a flat 368px and overflowed a 360px phone. It is fluid now,
 * capped at the drawn width, so desktop is unchanged. This renders on the
 * new-source screen during an upload, not only on the source page.
 */
export function ProcessingState({
  title,
  status,
  value,
  showPercent = false,
}: {
  title: string;
  status?: string;
  value?: number;
  showPercent?: boolean;
}) {
  const determinate = typeof value === "number";
  const pct = determinate ? Math.min(100, Math.max(0, Math.round(value))) : 0;
  return (
    <div className="flex flex-col items-center gap-3 px-4 py-16">
      <p className="text-section font-sans text-text-strong-950">{title}</p>
      {showPercent && determinate ? (
        <p className="text-body-large font-sans tabular-nums text-text-sub-600" data-processing-percent>
          {pct}%
        </p>
      ) : status ? (
        <p className="text-body-large font-sans text-text-sub-600">{status}</p>
      ) : null}
      <div
        className="mt-6 h-2 w-full max-w-92 overflow-hidden rounded-full bg-bg-weak-50"
        role="progressbar"
        aria-label={title}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={determinate ? pct : undefined}
        data-indeterminate={determinate ? undefined : "true"}
      >
        {determinate ? (
          <div className="h-full rounded-full bg-orange-500" style={{ width: `${pct}%` }} />
        ) : (
          <div className="processing-indeterminate h-full w-2/5 rounded-full bg-orange-500" />
        )}
      </div>
    </div>
  );
}
