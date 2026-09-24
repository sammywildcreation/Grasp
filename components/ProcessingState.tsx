/**
 * Processing, from "Document upload — processing".
 *
 * A title, a status line and a track. The track is drawn empty in the frame —
 * bg/weak-50 the whole way across, with no fill colour specified — so the fill
 * is only rendered when a value is passed, and its colour is still an open
 * question.
 *
 * The track was a flat 368px and overflowed a 360px phone. It is fluid now,
 * capped at the drawn width, so desktop is unchanged. This renders on the
 * new-source screen during an upload, not only on the source page.
 */
export function ProcessingState({
  title,
  status,
  value,
}: {
  title: string;
  status: string;
  value?: number;
}) {
  return (
    <div className="flex flex-col items-center gap-3 px-4 py-16">
      <p className="text-section font-sans text-text-strong-950">{title}</p>
      <p className="text-body-large font-sans text-text-soft-400">{status}</p>
      <div className="mt-6 h-2 w-full max-w-92 overflow-hidden rounded-full bg-bg-weak-50">
        {typeof value === "number" ? (
          <div
            className="h-full rounded-full bg-orange-500"
            style={{ width: `${Math.min(100, Math.max(0, value))}%` }}
          />
        ) : null}
      </div>
    </div>
  );
}
