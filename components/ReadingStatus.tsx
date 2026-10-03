"use client";

import { useEffect, useMemo, useState } from "react";
import { readingUnits, statusLabel, unitAtOffset } from "@/lib/reading";
import type { PageText } from "@/lib/search";
import { webSpeaker } from "@/lib/speech-web";

/**
 * The pill itself, from "Read aloud — reading, highlighted" (`5636:7372`).
 *
 * `bg/weak-50` ground, `text/strong-950` ink, an orange dot. The dot carries no
 * text, so the brand orange is the point there and no contrast rule applies.
 *
 * The frame draws the text at 12.5/17, which is not a step in the ramp. It is
 * `onest-medium-xs-1` (12/16): 12 is half a pixel away and 14/20 is a pixel and
 * a half. No step was added for it.
 *
 * Not a live region. A sentence boundary arrives every few seconds for as long
 * as the reading runs, and announcing each one over the voice that is already
 * reading the document would be noise.
 */
export function ReadingStatusPill({ label }: { label: string }) {
  return (
    <div className="pointer-events-none flex w-max max-w-full items-center gap-2 rounded-full bg-bg-weak-50 py-2 pr-3.5 pl-3 text-onest-medium-xs-1 whitespace-nowrap text-text-strong-950">
      <span aria-hidden className="size-1.75 shrink-0 rounded-full bg-orange-500" />
      {label}
    </div>
  );
}

/**
 * Pinned to the top-left of the reading pane, under the sticky chrome, for as
 * long as anything is being read.
 *
 * It is status, not an annotation: it says where the reading is, and a status
 * that moves with the sentence — or goes when the sentence scrolls away — is
 * not glanceable. So it does not know where the sentence is at all. It is told
 * the position by the speaker alone, which means it cannot disappear for want
 * of a sentence on screen (the PDF virtualises, so there often is not one).
 *
 * `sticky` inside the pane rather than `fixed` over the page: it scrolls with
 * the pane's own box, needs no measuring, and a transformed ancestor — the
 * style guide's frames have one — cannot shift it. The zero-height wrapper takes
 * no room from the document; the pill overflows it. Below `lg` the chrome is
 * outside the pane, so the pill sits 16px from the top of it; from `lg` it is
 * the chrome's height plus the same 16px, which is `--source-header-h`.
 *
 * It does float over text scrolling under it, like the toolbar pills at the
 * bottom do. What it never covers is the sentence being followed: follow mode
 * keeps that `STATUS_PILL_ROOM` below the chrome.
 */
export function ReadingStatus({ pages }: { pages: PageText[] }) {
  const units = useMemo(() => readingUnits(pages), [pages]);
  const [at, setAt] = useState<{
    sentence: number;
    fromSelection: boolean;
  } | null>(null);

  useEffect(() => {
    const update = () => {
      const state = webSpeaker.getState();
      const index =
        state.status === "idle"
          ? -1
          : unitAtOffset(units, webSpeaker.getOffset());
      if (index < 0) {
        setAt(null);
        return;
      }
      // Notified on every word. The pill only changes when the sentence does,
      // and returning the same object makes React skip the render.
      setAt((current) =>
        current?.sentence === index + 1 &&
        current.fromSelection === state.fromSelection
          ? current
          : { sentence: index + 1, fromSelection: state.fromSelection },
      );
    };
    update();
    return webSpeaker.subscribe(update);
  }, [units]);

  if (!at) return null;

  return (
    <div
      className="pointer-events-none sticky top-4 z-10 h-0 px-4 sm:px-8 lg:top-(--source-header-h)"
    >
      <ReadingStatusPill
        label={statusLabel(at.fromSelection, at.sentence, units.length)}
      />
    </div>
  );
}
