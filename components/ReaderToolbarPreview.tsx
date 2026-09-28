"use client";

import { useState } from "react";
import { PageSelect } from "./PageSelect";
import { PageDensity, ReaderToolbar, ZoomControl } from "./ReaderToolbar";
import { SegmentedControl } from "./SegmentedControl";
import { SourceIndexMenu } from "./SourceIndex";
import { SourceSearch } from "./SourceSearch";
import { Icon } from "./Icon";
import { sourceViewOptions, type SourceView } from "@/lib/source-view";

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
  const [view, setView] = useState<SourceView>("document");

  return (
    // 720 = the frame's 680 container plus its 20px insets. Fixed, and the
    // wrapper scrolls, because a gallery column narrower than that clips the
    // right pill and makes the spacing impossible to judge.
    <div className="w-full overflow-x-auto">
      <div className="relative h-40 w-[720px] shrink-0 overflow-hidden rounded-14 border border-stroke-soft-200 bg-bg-soft-200">
        <ReaderToolbar
          viewToggle={
            <SegmentedControl
              label="View"
              size="sm"
              options={sourceViewOptions}
              value={view}
              onChange={setView}
            />
          }
          index={<SourceIndexMenu outline={null} pages={PAGES} currentPage={2} />}
          zoom={<ZoomControl percent={100} />}
          readAloud={
            <button
              type="button"
              disabled
              aria-label="Read aloud"
              title="Read aloud is not available yet"
              className="flex shrink-0 cursor-not-allowed items-center gap-2 text-text-soft-400"
            >
              <Icon name="volume-high" className="size-6" />
            </button>
          }
          search={<SourceSearch pages={PAGES} view={view} />}
          pageNav={<PageDensity />}
          pageSelect={<PageSelect currentPage={2} pageCount={192} />}
        />
      </div>
    </div>
  );
}
