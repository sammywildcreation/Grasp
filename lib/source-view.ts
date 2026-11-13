/**
 * Which view of a source the reader last chose: the extracted Text or the
 * rendered Document. **Default is Text** (29 Sep 2026).
 *
 * Text leading is not a reordering of two equals. The Text view does not cost
 * a PDF download — for an 18-page source that is megabytes against 32.7KB of
 * text — so opening a source now costs almost nothing on mobile data, and the
 * document is there for whoever wants it.
 *
 * This is a cookie rather than localStorage, and the difference matters: a
 * choice the server cannot read until hydration is a choice made too late. On
 * the request, the server knows before it renders and the PDF is never fetched
 * at all. That was the argument when Document led; it is the same argument,
 * now paying off on the first visit rather than the second.
 *
 * The text itself always ships with the page either way. Withholding it would
 * save little and cost a Lagos-to-London round trip on every toggle.
 */
import { canHighlight, CITE_HIGHLIGHT, clearCite, paint, rangesFor } from "./highlight";

export type SourceView = "document" | "text";

export const SOURCE_VIEW_COOKIE = "grasp-source-view";

/** Fired when a page chip has taken the reader to a page. */
export const SOURCE_PAGE_EVENT = "grasp:source-page";

/**
 * Fired when a time chip in a summary asks the player to play from a moment. Detail is `{ ms }`.
 *
 * An event for the reason SOURCE_PAGE_EVENT is one: the chip is inside the summary panel and the player is in the
 * reader, and a callback threaded between them would couple two components for one interaction. The sheet listens
 * as well, so on a phone it drops to half and the player behind it can be seen.
 */
export const SOURCE_SEEK_EVENT = "grasp:source-seek";

/** Asks the player to seek to `ms` and play. Nothing happens if there is no player on the page. */
export function seekSourceTime(ms: number) {
  window.dispatchEvent(new CustomEvent(SOURCE_SEEK_EVENT, { detail: { ms } }));
}

/**
 * Fired when an activity pill opens an activity.
 *
 * The desktop panel opens on History and you choose from it; the mobile
 * frames put the pills in the top bar and tapping Summary raises the sheet
 * with the summary already in it. One SummaryPanel serves both, so its view
 * cannot be decided by breakpoint — the pill says which view it wants, the
 * same way a page chip says the sheet should drop.
 */
export const SOURCE_ACTIVITY_EVENT = "grasp:source-activity";

/**
 * Fired when the set of activities that exist for this source changes.
 *
 * The pills tell a phone reader what they can open. They also have to tell
 * them what is already there: three identical pills cannot say whether a
 * summary is waiting or whether tapping would start one, which is the question
 * the Library row's chips answer on every other screen.
 *
 * The server knows the answer on arrival and the panel knows it after that, so
 * the panel announces changes rather than the pills re-querying. Detail is
 * `{ made: string[] }`.
 */
export const SOURCE_MADE_EVENT = "grasp:source-made";

/** Anything unrecognised, including no cookie at all, is Text. */
export function parseSourceView(value: string | undefined): SourceView {
  return value === "document" ? "document" : "text";
}

/**
 * Written from the client so toggling costs nothing. Read on the server on the
 * next load. A year, because this is a reading preference, not a session.
 */
export function rememberSourceView(view: SourceView) {
  const secure = location.protocol === "https:" ? "; secure" : "";
  document.cookie =
    `${SOURCE_VIEW_COOKIE}=${view}; path=/; max-age=31536000; samesite=lax` +
    secure;
}

/**
 * The id a page carries in each view.
 *
 * Two schemes rather than one, because both views can be in the DOM at the
 * same time: once the PDF has loaded, SourceBody hides it rather than
 * unmounting it so a toggle does not re-download it. One shared id would be a
 * duplicate id, and `getElementById` would answer with whichever came first —
 * possibly the hidden one.
 */
export function sourcePageId(view: SourceView, page: number) {
  return view === "document" ? `pdf-page-${page}` : `text-page-${page}`;
}

/**
 * Take the reader to a cited page, in whichever view they are reading.
 *
 * This is what makes the page chip an argument rather than a label: the claim
 * says page 7, and one click puts page 7 in front of you to check it against.
 *
 * Returns false when the page is not on screen to scroll to — the commonest
 * case being a chip clicked in the second or two before the PDF has finished
 * loading, when no page elements exist yet.
 */
export function scrollToSourcePage(page: number) {
  const candidates = [
    document.getElementById(sourcePageId("document", page)),
    document.getElementById(sourcePageId("text", page)),
  ];

  // offsetParent is null inside a display:none subtree, which is exactly how
  // the inactive view is held, so this picks the one actually being read.
  const target = candidates.find((el) => el && el.offsetParent !== null);
  if (!target) return false;

  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  target.scrollIntoView({
    behavior: reduced ? "auto" : "smooth",
    block: "start",
  });

  // On a phone the summary is a sheet sitting over the document, so scrolling
  // the page into view is useless while the sheet covers it. The sheet listens
  // for this and drops to half height. An event rather than a prop because the
  // chip is inside the summary and the sheet is its grandparent's sibling —
  // threading a callback through SummaryPanel to reach it would couple the two
  // for one interaction.
  window.dispatchEvent(
    new CustomEvent(SOURCE_PAGE_EVENT, { detail: { page } }),
  );
  return true;
}

/** How long the cited part stays marked. Long enough to find it after a smooth scroll, short enough not to be mistaken for a selection. */
export const CITE_HIGHLIGHT_MS = 3000;

let citeTimer: ReturnType<typeof setTimeout> | null = null;

/**
 * A pasted text's chip does two things: it takes the reader to the PART (`scrollToSourcePage`, which finds `text-page-N`), and it marks the
 * passage, so the reader sees exactly which words the claim came from and not only roughly where. The whole part is marked, because a part is
 * the unit a citation names. Nothing is mutated (the CSS Custom Highlight API), it clears itself, and a browser without the API still gets the
 * scroll. Returns false when there is nothing on screen to mark.
 */
export function highlightSourcePart(page: number): boolean {
  const host = document.getElementById(sourcePageId("text", page));
  if (!host || !canHighlight()) return false;
  // The part's text and not its "Part N" label: from just after the label (when there is one) to the end of the part.
  const range = document.createRange();
  range.selectNodeContents(host);
  const label = host.querySelector("[data-page-label]");
  if (label) range.setStartAfter(label);
  if (!paint(CITE_HIGHLIGHT, [range])) return false;
  if (citeTimer) clearTimeout(citeTimer);
  citeTimer = setTimeout(() => {
    clearCite();
    citeTimer = null;
  }, CITE_HIGHLIGHT_MS);
  return true;
}

/** The pane a page scrolls inside, or null when the window is doing it. */
function nearestScroller(el: Element): HTMLElement | null {
  let node = el.parentElement;
  while (node) {
    const { overflowY } = getComputedStyle(node);
    if (/auto|scroll/.test(overflowY) && node.scrollHeight > node.clientHeight) {
      return node;
    }
    node = node.parentElement;
  }
  return null;
}

/** How long to keep looking for a heading after landing on its page. */
const HEADING_ATTEMPTS = 40;

/**
 * Take the reader to a *section*, not to the top of the page it starts on.
 *
 * `scrollToSourcePage` lands at the top of page 14. If the heading is halfway
 * down page 14, the reader still has to hunt for it — which makes an index a
 * list of page numbers wearing a section's name. Clicking a section has to
 * land on the section.
 *
 * **It reuses the search highlighter's matcher.** `rangesFor` already finds a
 * phrase that is split across spans or broken by a line, in either view, which
 * is the hard half of this and was already solved and tested. The PDF's text
 * layer arrives a moment after the page mounts, so this retries for a few
 * frames the way search does, rather than assuming the DOM is ready.
 *
 * **When the heading cannot be found it stays at the page top.** A real
 * outline's bookmark titles are often abbreviated and may appear nowhere in
 * the text; landing somewhere plausible-but-wrong is worse than landing
 * coarsely, because the reader believes it.
 */
export function scrollToSourceHeading(
  view: SourceView,
  page: number,
  heading: string,
) {
  // Coarse first, and unconditionally: this is what mounts the page.
  scrollToSourcePage(page);
  if (!heading.trim()) return;

  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let attempts = 0;

  const refine = () => {
    const host = document.getElementById(sourcePageId(view, page));
    // offsetParent is null in the hidden view and while a PDF page lays out.
    if (host && host.offsetParent !== null) {
      const [range] = rangesFor(host, heading);
      const el = range?.startContainer.parentElement;
      if (el) {
        const scroller = nearestScroller(el);
        // The same line a page lands on, so a section and a page chip agree.
        const margin =
          parseFloat(getComputedStyle(el).getPropertyValue("--source-header-h")) || 0;
        if (scroller) {
          const top =
            scroller.scrollTop +
            (el.getBoundingClientRect().top - scroller.getBoundingClientRect().top) -
            margin;
          scroller.scrollTo({ top, behavior: reduced ? "auto" : "smooth" });
        } else {
          el.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
        }
        return;
      }
    }
    if (++attempts < HEADING_ATTEMPTS) requestAnimationFrame(refine);
  };

  refine();
}
