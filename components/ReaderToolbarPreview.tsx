"use client";

import { useState, useSyncExternalStore } from "react";
import { PageSelect } from "./PageSelect";
import { ReadAloudBar } from "./ReadAloudBar";
import { ReaderToolbar, ViewPair, ZoomControl } from "./ReaderToolbar";
import { SourceIndexMenu } from "./SourceIndex";
import { SourceSearch } from "./SourceSearch";
import { Icon } from "./Icon";
import { serverSpeechState, webSpeaker } from "@/lib/speech-web";
import type { SourceView } from "@/lib/source-view";

/**
 * The reader's two floating bars, at the width the frame draws them.
 *
 * The gallery's source block renders `SourceBody` in one of two columns, which
 * leaves the reading pane far narrower than any real screen — the bars do not
 * fit there and nothing about their spacing can be judged. This gives them a
 * 680px container, which is the frame's own `Toolbar Container` width.
 *
 * It needs a client wrapper because the view toggle takes a callback, and a
 * Server Component cannot hand one across the boundary.
 */
const PAGES = [
  { page: 1, text: "Introduction\n\nImpact measurement is how a venture proves its claims." },
  { page: 2, text: "Outputs, outcomes and impact\n\nAn output is what you produce." },
  { page: 3, text: "The counterfactual\n\nThe hardest question a funder asks." },
];

export function ReaderToolbarPreview() {
  const [view, setView] = useState<SourceView>("text");
  const [zoom, setZoom] = useState(100);
  const speech = useSyncExternalStore(
    webSpeaker.subscribe,
    webSpeaker.getState,
    serverSpeechState,
  );

  return (
    // 720 = the frame's 680 container plus its 20px insets. Fixed, and the
    // wrapper scrolls, because a gallery column narrower than that clips the
    // right pill and makes the spacing impossible to judge.
    <div className="w-full overflow-x-auto">
      <div className="relative h-40 w-[720px] shrink-0 overflow-hidden rounded-14 border border-stroke-soft-200 bg-bg-soft-200">
        <ReaderToolbar
          index={<SourceIndexMenu outline={null} pages={PAGES} currentPage={2} view={view} />}
          zoom={<ZoomControl percent={zoom} onChange={setZoom} />}
          readAloud={
            <button
              type="button"
              aria-label="Read aloud"
              onClick={() =>
                webSpeaker.speak(PAGES.map((p) => p.text).join("\n\n"))
              }
              className="flex shrink-0 items-center gap-2 text-text-strong-950 transition-colors hover:text-text-sub-600"
            >
              <Icon name="volume-high" className="size-6" />
              <span className="text-ui-label">Read Aloud</span>
            </button>
          }
          search={<SourceSearch pages={PAGES} view={view} />}
          pageNav={<ViewPair value={view} onChange={setView} />}
          pageSelect={<PageSelect currentPage={2} pageCount={192} />}
          replaceLeft={speech.status === "idle" ? undefined : <ReadAloudBar />}
        />
      </div>
    </div>
  );
}
