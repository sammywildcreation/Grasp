import Link from "next/link";
import { Icon, type IconName } from "./Icon";

/**
 * The New source screen's tab bar and pane header, from the frames (`Document upload — file` `5590:13604` and its siblings, 14 Nov 2026, Sam's ruling:
 * "the tab bar moves to Sam's frame"). It replaces a text-only segmented control that nothing on record explained.
 *
 * THE FRAME: a full-width bar with a hairline under it, three equal tabs each with an icon and a label, the active one orange with an orange underline.
 *
 * TWO DIVERGENCES, recorded here and in NEW-SOURCE-DIFF.md, and the frame needs correcting for both:
 *  1. **The active orange is `orange/600` (`#c83f04`, 5.04:1 on white), not the frame's `#fb7237` (2.78:1).** The same step the active transcript line took.
 *     The underline takes it too: an indicator needs 3:1 and `#fb7237` is 2.78.
 *  2. **No chevron after each label.** The frame draws one (`arrow-right-s-line`); a chevron after a label reads as a menu that opens, and nothing opens. It is
 *     not built. (It was recommended for removal in NEW-SOURCE-DIFF.md; Sam's ruling asked for the underline and the icons and did not mention it.)
 * The icons are the exported set's (`file-02`, `play-list`, `mic-02`), never drawn here.
 */
export type SourceTab = "document" | "audio" | "record" | "link";

export const SOURCE_TABS: readonly { value: SourceTab; label: string; icon: IconName }[] = [
  { value: "document", label: "Document", icon: "file-02" },
  { value: "audio", label: "Audio & video", icon: "play-list" },
  { value: "record", label: "Record", icon: "mic-02" },
  // The fourth tab (14 Nov 2026): a screen called New source must be able to add every kind of source. No frame draws it; the icon is the one Home's link row uses.
  { value: "link", label: "Link", icon: "link-05" },
];

export function UploadTabs({ value, onChange }: { value: SourceTab; onChange?: (tab: SourceTab) => void }) {
  return (
    <div role="tablist" aria-label="Source type" className="flex w-full shrink-0 border-b border-stroke-soft-200 bg-bg-white-0">
      {SOURCE_TABS.map((t) => {
        const on = value === t.value;
        return (
          <button
            key={t.value}
            type="button"
            role="tab"
            aria-selected={on}
            onClick={() => onChange?.(t.value)}
            className={`-mb-px flex min-h-12 min-w-0 flex-auto items-center justify-center gap-1.5 border-b-2 px-1 py-3 text-ui-label transition-colors sm:gap-2 sm:px-2 ${
              on ? "border-orange-600 text-orange-600" : "border-transparent text-text-sub-600 hover:text-text-strong-950"
            }`}
          >
            {/* Below 420px the three labels need the room more than the icons do ("Audio & video" is 91px, a third of a 360 phone is under 115). */}
            <Icon name={t.icon} className="hidden size-4.5 shrink-0 min-[420px]:block" />
            <span className="truncate">{t.label}</span>
          </button>
        );
      })}
    </div>
  );
}

/**
 * The pane header the frames draw: the source's name (`Untitled`, because there is no source yet) and the orange New source button. **No Share:** it was drawn here and is
 * removed everywhere (11 Nov 2026) until Sam knows what would be shared. Desktop only: below 1024px the top bar already names the screen ("New source").
 * New source is the one orange button in Grasp (7 Oct 2026); on this page it points at the page it is on, as the frame draws it.
 */
export function UploadPaneHeader() {
  return (
    <header className="hidden shrink-0 items-center justify-between gap-4 px-4 py-[15px] lg:flex">
      <p className="min-w-0 flex-1 truncate text-body text-text-sub-600">Untitled</p>
      <Link
        href="/upload"
        className="flex h-10 shrink-0 items-center gap-2 rounded-12 bg-fill-primary px-3 py-2 text-onest-regular-xs text-text-on-primary transition-colors hover:bg-hover-primary"
      >
        <Icon name="add-circle" className="size-5" />
        New source
      </Link>
    </header>
  );
}
