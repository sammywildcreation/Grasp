import Link from "next/link";
import { Icon, type IconName } from "./Icon";
import { cardKind, formatBytes, formatSourceDate } from "@/lib/source-format";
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
 * The frame puts a `more-01` menu at the left of each row. It is not here: its
 * only entry would be Delete, which is piece four, and a menu that opens onto
 * nothing is worse than no menu.
 */
const KIND_ICONS: Record<string, IconName> = {
  document: "file-02",
  "audio-video": "play-list",
  recording: "mic-02",
  link: "link-05",
};

const ACTIVITY_LABELS: Record<string, string> = {
  summary: "Summary",
  quiz: "Quiz",
  flashcards: "Flashcards",
  transcript: "Transcript",
};

export function LibraryRow({ source }: { source: LibrarySource }) {
  const icon = KIND_ICONS[cardKind(source.kind)] ?? "file-02";
  const made = (source.activities ?? [])
    .map((a) => ACTIVITY_LABELS[a.kind])
    .filter(Boolean);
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
    <Link
      href={`/sources/${source.id}`}
      className="flex flex-col gap-1.5 rounded-10 px-3 py-2.5 transition-colors hover:bg-hover-weak md:h-[42px] md:flex-row md:items-center md:gap-0 md:py-0"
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
  );
}
