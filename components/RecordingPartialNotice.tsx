import { Button } from "./Button";
import { PARTIAL_DEFAULT, PARTIAL_REASONS } from "@/lib/partial-reasons";

/**
 * The partial notice for a recording. COPY IS MINE, flagged: nothing was drawn for it.
 *
 * It names no count and no range, because a recording has no pages to count and the unit it was cut into is not
 * something a reader should ever meet. The reasons that do not mention pages are the document's, unchanged.
 */
const RECORDING_SELF_NAMING: Record<string, { reason: string; retry: boolean }> = {
  pages_without_content: { reason: "Some parts had nothing to summarise.", retry: false },
  pages_not_summarised: { reason: "Some parts couldn’t be summarised. You can try again.", retry: true },
};

export const RECORDING_PARTIAL_TITLE = "This summary doesn’t cover the whole recording.";
export const RECORDING_STILL_WRITING = "Still going through the recording…";
export const RECORDING_SUBTITLE =
  "A summary of this recording, with every point linked to the moment it came from.";

export function RecordingPartialNotice({ errorCode, onRetry }: { errorCode: string | null; onRetry?: () => void }) {
  const { reason, retry } =
    (errorCode && (RECORDING_SELF_NAMING[errorCode] ?? PARTIAL_REASONS[errorCode])) || PARTIAL_DEFAULT;
  return (
    <div className="flex flex-col items-start gap-3 rounded-14 border-l-[3px] border-orange-500 bg-bg-weak-50 px-5 py-4">
      <div className="flex flex-col gap-1">
        <p className="text-ui-label text-text-strong-950">{RECORDING_PARTIAL_TITLE}</p>
        <p className="text-small text-text-sub-600">{reason}</p>
      </div>
      {retry ? (
        <Button variant="primary" onClick={onRetry}>
          Try again
        </Button>
      ) : null}
    </div>
  );
}
