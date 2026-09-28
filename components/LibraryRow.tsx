"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Icon, type IconName } from "./Icon";
import { cardKind, formatBytes, formatSourceDate } from "@/lib/source-format";
import { CHIP_LABELS, deletableKinds } from "@/lib/source-delete";
import type { LibrarySource } from "@/lib/library";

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
 * The frame's `more-01` menu sits at the left of the row, and Delete is its
 * one entry. It renders only when `onDelete` is passed, so the style guide can
 * show the row without a menu that goes nowhere.
 *
 * **The menu is a sibling of the link, not a child of it.** A button inside an
 * anchor is invalid, and nesting it would make every press of it a navigation
 * as well.
 */
const KIND_ICONS: Record<string, IconName> = {
  document: "file-02",
  "audio-video": "play-list",
  recording: "mic-02",
  link: "link-05",
};

export function LibraryRow({
  source,
  onDelete,
}: {
  source: LibrarySource;
  /** Omitted on the style guide, where the menu would open onto nothing. */
  onDelete?: (source: LibrarySource) => void;
}) {
  const icon = KIND_ICONS[cardKind(source.kind)] ?? "file-02";
  // Shared with the delete confirm so the two cannot disagree about what has
  // been made — including a transcript, which is not an activity.
  const made = deletableKinds(source.activities, source.has_transcript).map(
    (kind) => CHIP_LABELS[kind],
  );
  const size = formatBytes(source.size_bytes);
  const date = formatSourceDate(source.created_at);

  const chips =
    made.length > 0
      ? made.map((label) => (
          <span
            key={label}
            className="rounded-6 bg-bg-weak-50 px-2 py-0.5 text-caption text-text-soft-400"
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
    <div className="flex items-center gap-1.5">
      {onDelete ? <RowMenu source={source} onDelete={onDelete} /> : null}

      <Link
        href={`/sources/${source.id}`}
        className="flex min-w-0 flex-1 flex-col gap-1.5 rounded-10 px-3 py-2.5 transition-colors hover:bg-hover-weak md:h-[42px] md:flex-row md:items-center md:gap-0 md:py-0"
      >
        <span className="flex min-w-0 flex-1 items-center gap-2.5">
          <Icon name={icon} className="size-5 shrink-0 text-text-soft-400" />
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
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1.5 pl-7.5 md:hidden">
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
    </div>
  );
}

/**
 * One entry, and it destroys things — so the menu is built rather than reached
 * for. Escape and a click outside both close it, because a menu that only
 * closes by choosing something is a menu that gets chosen from by accident.
 *
 * Not the Popover API: light dismiss comes free there, but positioning it
 * beside its button needs CSS anchor positioning, which Firefox does not have.
 */
function RowMenu({
  source,
  onDelete,
}: {
  source: LibrarySource;
  onDelete: (source: LibrarySource) => void;
}) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={box} className="relative shrink-0">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Actions for ${source.title}`}
        onClick={() => setOpen((v) => !v)}
        className="flex size-6 items-center justify-center rounded-6 text-text-soft-400 transition-colors hover:bg-hover-weak hover:text-text-sub-600"
      >
        <Icon name="more-01" className="size-5" />
      </button>

      {open ? (
        <div
          role="menu"
          className="absolute left-0 top-7 z-20 min-w-36 rounded-10 border border-stroke-soft-200 bg-bg-white-0 p-1 shadow-[0_12px_24px_-8px_rgba(0,0,0,0.18)]"
        >
          <button
            type="button"
            role="menuitem"
            autoFocus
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
