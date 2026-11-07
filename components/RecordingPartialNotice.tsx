import { Button } from "./Button";
import { partialReasons } from "@/lib/partial-reasons";
import { PARTIAL_DEFAULT } from "@/lib/partial-reasons";
import { mediaPartialTitle } from "@/lib/summary-copy";
import type { MediaNoun } from "@/lib/source-noun";

/**
 * The partial notice for timed media (audio, video, a recording). COPY IS MINE, flagged: nothing was drawn for it.
 *
 * It names no count and no range, because the source has no pages to count and the unit it was cut into is not something a
 * reader should ever meet. The reasons that do not mention pages are the document's, with the source's own noun. The noun is
 * the one `source-noun.ts` defines for this source's kind: never "recording" for an uploaded audio file.
 */
const SELF_NAMING: Record<string, { reason: string; retry: boolean }> = {
  pages_without_content: { reason: "Some parts had nothing to summarise.", retry: false },
  pages_not_summarised: { reason: "Some parts couldn’t be summarised. You can try again.", retry: true },
};

export function RecordingPartialNotice({
  media,
  errorCode,
  onRetry,
}: {
  media: MediaNoun;
  errorCode: string | null;
  onRetry?: () => void;
}) {
  const { reason, retry } =
    (errorCode && (SELF_NAMING[errorCode] ?? partialReasons(media)[errorCode])) || PARTIAL_DEFAULT;
  return (
    <div className="flex flex-col items-start gap-3 rounded-14 border-l-[3px] border-orange-500 bg-bg-weak-50 px-5 py-4">
      <div className="flex flex-col gap-1">
        <p className="text-ui-label text-text-strong-950">{mediaPartialTitle(media)}</p>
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
