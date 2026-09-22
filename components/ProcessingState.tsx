/**
 * Processing, from "Document upload — processing".
 *
 * A title, a status line and a track. The track is drawn empty in the frame —
 * bg/weak-50 the whole way across, with no fill colour specified — so the fill
 * is only rendered when a value is passed, and its colour is still an open
 * question.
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
    <div className="flex flex-col items-center gap-3 py-16">
      <p className="text-section font-sans text-text-strong-950">{title}</p>
      <p className="text-body-large font-sans text-text-soft-400">{status}</p>
      <div className="mt-6 h-2 w-92 overflow-hidden rounded-full bg-bg-weak-50">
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
