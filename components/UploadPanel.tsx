import { WelcomePanel } from "./WelcomePanel";
import { sourceTypeLabel } from "@/lib/panel-view";
import type { SourceTab } from "./UploadTabs";

/**
 * The right-hand panel on the New source screen, as the frames draw it (14 Nov 2026; Sam's 6 Oct ruling is that it is present here): the source type for a header,
 * the welcome, and Quiz, Flashcards and Summary DISABLED, because there is no source yet and so nothing to generate from. The welcome's line says what comes first.
 *
 * Not drawn, on purpose: the frame's minimise `–` (piece 9, unbuilt) and the ask box (7 Oct: not built, and not rendered even inert; a send button wired to
 * nothing is a button that lies). Desktop only, from 1280px, where the source page's own panel lives.
 */
export function UploadPanel({ tab }: { tab: SourceTab }) {
  const kind = tab === "audio" ? "audio" : tab === "record" ? "recording" : tab === "link" ? "link" : "document";
  return (
    <aside
      aria-label="Tools"
      className="hidden min-h-0 w-110 shrink-0 flex-col gap-5 overflow-hidden rounded-18 bg-bg-white-0 p-6 xl:flex"
    >
      <p className="shrink-0 truncate text-ui-label text-text-sub-600">{sourceTypeLabel(kind)}</p>
      <div className="flex min-h-0 flex-1 flex-col">
        <WelcomePanel noSource />
      </div>
    </aside>
  );
}
