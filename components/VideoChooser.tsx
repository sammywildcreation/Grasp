"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "./Button";
import { createOriginalTicket } from "@/app/(app)/actions";
import { prepareListeningCopy } from "@/lib/listening-copy";
import { rememberLocalFile, readVideoDurationMs, sameVideo } from "@/lib/local-media";
import type { OriginalState } from "@/lib/original-state";
import { VIDEO_ACCEPT } from "@/lib/upload";
import { VIDEO_COPY } from "@/lib/video-copy";

/**
 * Under a video's thumbnail when its picture is not on this device: the ruled sentence, and "Choose the file again" (video, 10 Nov 2026).
 *
 * Choosing the file again is NOT an upload (Sam's ruling 3): the file is checked against the one that was brought (the same size, and the
 * same length when the browser can say) and handed to the player, and playback is instant. It is the same flow the audio listening copy
 * has, with one difference: there the file is made into a copy and uploaded; here it is only remembered. If the listening copy never
 * arrived (`copyState`), the file in hand is the chance to make it, quietly and in the background, exactly as the audio notice does, so a
 * source whose sound was lost is repaired by the same one choosing. A failure there changes nothing the reader is looking at.
 *
 * `cannotPlay` is the other case this renders for: a file was chosen and the browser's own player refused it.
 */
export function VideoChooser({
  sourceId,
  sizeBytes,
  durationMs,
  copyState,
  cannotPlay,
}: {
  sourceId: string;
  /** `sources.size_bytes`: the size of the file the reader brought. */
  sizeBytes: number | null;
  durationMs: number | null;
  /** Whether the sound's listening copy is there; anything but "ready" or null is repaired when the file is chosen again. */
  copyState: OriginalState;
  cannotPlay: boolean;
}) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function chosen(file: File | undefined) {
    if (!file) return;
    setMessage(null);
    setBusy(true);
    try {
      const verdict = sameVideo(file, { sizeBytes, durationMs }, await readVideoDurationMs(file));
      if (!verdict.ok) {
        setMessage(verdict.reason === "different_file" ? VIDEO_COPY.notTheSameFile : VIDEO_COPY.cannotPlay);
        return;
      }
      rememberLocalFile(sourceId, file);
      if (copyState !== null && copyState !== "ready") {
        const ticket = await createOriginalTicket(sourceId);
        if (ticket.ok) {
          void prepareListeningCopy(sourceId, file, { path: ticket.path, token: ticket.token }).then((r) => {
            if (r === "ready") router.refresh();
          });
        }
      }
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  return (
    <div data-video-chooser="" className="flex flex-col items-start gap-3 pt-4">
      <p className="text-body text-text-sub-600">{cannotPlay ? VIDEO_COPY.cannotPlay : VIDEO_COPY.stays}</p>
      <input ref={input} type="file" accept={VIDEO_ACCEPT} className="sr-only" onChange={(e) => void chosen(e.target.files?.[0])} />
      <Button variant="secondary" disabled={busy} onClick={() => input.current?.click()}>
        {VIDEO_COPY.chooseAgain}
      </Button>
      {message ? (
        <p role="alert" className="text-small text-state-error-text">
          {message}
        </p>
      ) : null}
    </div>
  );
}
