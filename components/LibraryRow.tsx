"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Icon, type IconName } from "./Icon";
import { cardKind, formatBytes, formatSourceDate } from "@/lib/source-format";
import { CHIP_LABELS, deletableKinds } from "@/lib/source-delete";
import type { LibrarySource } from "@/lib/library";
import { FAILED_LABEL, STUCK_LABEL } from "@/lib/stuck-source";

/**
 * One row of the Library, measured off "Library — history list" (5631:7118):
 * a 42px row, the kind icon, the name, the chips for what has been made from
 * it, then size and date on the right.
 *
 * The whole row is the link. In the grid the destination is an Open button,
 * but a list row that is only clickable on its title is a smaller target for
 * no reason — and finding one file among forty is this screen's whole job.
 *
 * **Below md the row is two lines and keeps the chips.** "What have I already
 * made from this?" is the question Library answers, and hiding the chips on a
 * phone would send the reader into each source to find out — the slow path the
 * list exists to replace. So the row gets taller and the screen gets less
 * dense, on purpose.
 *
 * What goes instead is file size: browsing your own library, it is the least
 * useful thing on the row. The kind is carried by the icon, so there is no
 * type label to drop — the row never had one; that lives on the card.
 *
 * **The `⋮` menu sits at the end of the row**, after the date, 24px in a 12px
 * gap (5631:7295 — `flex gap-[12px] items-center`). Delete is its one entry.
 *
 * It used to sit at the *start* and use `more-01`, a 3x3 dot grid. Nobody
 * found the delete: a dot grid reads as a drag handle, so the control promised
 * a reorder that never existed — Library is sorted newest first and grouped by
 * date, and there has never been any drag wiring on this element. The glyph is
 * `more-vertical` now, which is the one that reads as a menu.
 *
 * **The menu is a sibling of the link, not a child of it.** A button inside an
 * anchor is invalid, and nesting it would make every press of it a navigation
 * as well.
 *
 * **The row's ground is `bg/soft-200`, and the frame's border is not built.**
 * The frame draws `stroke/soft-200` around it, which measures **1.04:1 against
 * that ground in light and 1.18:1 in dark** — against 3:1 for a visible edge.
 * It is not a subtle border, it is no border, rendered. The ground already
 * separates the row from the page, so the hairline is dead weight and one more
 * thing to keep in step. The frame being wrong is not a reason to ship it.
 */
const KIND_ICONS: Record<string, IconName> = {
  document: "file-02",
  "audio-video": "play-list",
  recording: "mic-02",
  link: "link-05",
};

/**
 * Audio and video share a card kind, and its glyph (play-list) reads as video. A row says which it is, so audio takes
 * the microphone. MINE, flagged: no audio glyph is exported; mic-02 is the recording icon, so a dedicated one is a
 * design question.
 */
const ROW_ICONS: Record<string, IconName> = { audio: "mic-02" };

export function LibraryRow({
  source,
  onDelete,
}: {
  source: LibrarySource;
  /** Omitted on the style guide, where the menu would open onto nothing. */
  onDelete?: (source: LibrarySource) => void;
}) {
  const icon = ROW_ICONS[source.kind] ?? KIND_ICONS[cardKind(source.kind)] ?? "file-02";
  // Shared with the delete confirm so the two cannot disagree about what has
  // been made — including a transcript, which is not an activity.
  const made = deletableKinds(source.activities, source.has_transcript).map(
    (kind) => CHIP_LABELS[kind],
  );
  const size = formatBytes(source.size_bytes);
  const date = formatSourceDate(source.created_at);

  // A stuck source (`pending` past two minutes) says so in the same neutral chip the made activities use: plain, not red (23 Nov 2026).
  const labels = source.stuck ? [STUCK_LABEL, ...made] : source.failed ? [FAILED_LABEL, ...made] : made;
  const chips =
    labels.length > 0
      ? labels.map((label) => (
          <span
            key={label}
            className="rounded-6 bg-bg-weak-50 px-2 py-0.5 text-caption text-text-sub-600"
          >
            {label}
          </span>
        ))
      : null;

  const when = date ? (
    <span className="flex shrink-0 items-center gap-1.5 text-caption text-text-sub-600">
      <Icon name="calendar-03" className="size-4" />
      {date}
    </span>
  ) : null;

  return (
    <div className="flex items-center gap-3">
      <Link
        href={`/sources/${source.id}`}
        className="flex min-w-0 flex-1 flex-col gap-1.5 rounded-10 bg-bg-soft-200 px-3 py-2.5 transition-colors hover:bg-hover-weak md:h-[42px] md:flex-row md:items-center md:gap-0 md:py-0"
      >
        <span className="flex min-w-0 flex-1 items-center gap-2.5">
          {source.thumbnail_url ? (
            // eslint-disable-next-line @next/next/no-img-element -- a signed, private storage URL
            <img src={source.thumbnail_url} alt="" className="h-6 w-9 shrink-0 rounded-6 object-cover" />
          ) : (
            <Icon name={icon} className="size-5 shrink-0 text-text-soft-400" />
          )}
          <span className="truncate text-ui-label text-text-strong-950">
            {source.title}
          </span>
          {/* Inline beside the name once there is room for it. Muted on purpose:
              it answers a question the reader may not be asking, and must not
              compete with the name they are scanning for. */}
          {chips ? (
            <span className="hidden shrink-0 gap-1.5 md:flex">{chips}</span>
          ) : null}
        </span>

        {/* Second line on a phone, indented to sit under the name rather than
            under its icon. Size is absent here by design. */}
        <span className={`flex flex-wrap items-center gap-x-3 gap-y-1.5 ${source.thumbnail_url ? "pl-11.5" : "pl-7.5"} md:hidden`}>
          {chips}
          {when}
        </span>

        <span className="hidden shrink-0 items-center gap-5 md:flex">
          {size ? (
            <span className="text-ui-label text-text-strong-950">{size}</span>
          ) : null}
          {when}
        </span>
      </Link>

      {onDelete ? <RowMenu source={source} onDelete={onDelete} /> : null}
    </div>
  );
}

/**
 * One entry, and it destroys things — so the menu is built rather than reached
 * for. Escape and a click outside both close it, because a menu that only
 * closes by choosing something is a menu that gets chosen from by accident.
 *
 * **It is positioned `fixed`, from the trigger's rect.** The rows live in an
 * `overflow-y-auto` container, and an absolutely-positioned menu inside one is
 * clipped the moment it opens near the bottom — which is exactly where a long
 * library puts most of its rows. Fixed escapes that, at the price of going
 * stale on scroll, so it closes on scroll instead of chasing the trigger.
 *
 * It **right-aligns to the trigger** and **flips above** when there is not a
 * menu's height left below it, measured against the scroller rather than the
 * window: running out of list happens long before running out of screen.
 *
 * It still overlays the row below. A 42px menu under a 42px row cannot not —
 * that is accepted, and right-aligning under the `⋮` is what makes it
 * unambiguous which row it belongs to.
 *
 * Not the Popover API: light dismiss comes free there, but positioning it
 * beside its button needs CSS anchor positioning, which Firefox does not have.
 */

/** Distance between the trigger and the menu, either side of the flip. */
const MENU_OFFSET = 4;

/** The nearest ancestor that scrolls, whose bottom edge the flip is measured against. */
function scrollParent(el: HTMLElement): HTMLElement | null {
  let node = el.parentElement;
  while (node) {
    const { overflowY } = getComputedStyle(node);
    if (/auto|scroll|overlay/.test(overflowY) && node.scrollHeight > node.clientHeight) {
      return node;
    }
    node = node.parentElement;
  }
  return null;
}

function RowMenu({
  source,
  onDelete,
}: {
  source: LibrarySource;
  onDelete: (source: LibrarySource) => void;
}) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);

  // Placed by writing to the node, not through state. The menu's own height
  // decides the flip, so it has to exist and be measured first — and the
  // position is a fact about the DOM at one instant, not something a render
  // should be derived from. Same call as showModal() in the delete dialog.
  //
  // It renders hidden and is revealed here, which is why this can be a plain
  // effect on a server-rendered component rather than useLayoutEffect: there
  // is nothing visible to flash in the frame before it runs.
  useEffect(() => {
    if (!open) return;
    const t = trigger.current;
    const m = menu.current;
    if (!t || !m) return;

    const r = t.getBoundingClientRect();
    const height = m.offsetHeight;
    const limit =
      scrollParent(t)?.getBoundingClientRect().bottom ?? window.innerHeight;
    const below = r.bottom + MENU_OFFSET;
    const flip = below + height > limit;

    m.style.top = `${flip ? r.top - MENU_OFFSET - height : below}px`;
    m.style.right = `${window.innerWidth - r.right}px`;
    m.style.visibility = "visible";

    // `preventScroll` is load-bearing, not tidiness. autoFocus on a fixed
    // element that is still a DOM descendant of the scroller makes the browser
    // scroll the list to "reveal" it — which fires the scroll listener below,
    // which closes the menu. It only happened on rows near the bottom, which
    // is precisely where the flip matters, so it read as "the flip is broken".
    m.querySelector<HTMLElement>("[role='menuitem']")?.focus({ preventScroll: true });
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    // Capture, so a scroll inside the list container is caught too — a fixed
    // menu does not move with it.
    const close = () => setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, [open]);

  return (
    <div ref={box} className="shrink-0">
      {/* 24px is the drawn size and it is well under a finger. Below md the
          box grows to 44 rather than the hit area being faked with a
          pseudo-element: an invisible 44px target here would overlap the row
          link and swallow taps meant for the row. The frame is desktop-only,
          so this is a deviation with nothing to contradict it. */}
      <button
        ref={trigger}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`More options for ${source.title}`}
        onClick={() => setOpen((v) => !v)}
        className="flex size-11 items-center justify-center rounded-6 text-text-sub-600 transition-colors hover:bg-hover-weak hover:text-text-strong-950 md:size-6"
      >
        <Icon name="more-vertical" className="size-5" />
      </button>

      {open ? (
        <div
          ref={menu}
          role="menu"
          // Revealed by the effect above once it has been measured and placed.
          style={{ top: 0, right: 0, visibility: "hidden" }}
          className="fixed z-50 min-w-36 rounded-10 border border-stroke-soft-200 bg-bg-white-0 p-1 shadow-[0_12px_24px_-8px_rgba(0,0,0,0.18)]"
        >
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              onDelete(source);
            }}
            className="flex w-full items-center rounded-6 px-2.5 py-1.5 text-left text-ui-label text-state-error-text transition-colors hover:bg-hover-weak"
          >
            Delete
          </button>
        </div>
      ) : null}
    </div>
  );
}
