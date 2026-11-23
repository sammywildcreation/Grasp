/**
 * Library is history: everything you have worked on, newest first.
 *
 * The grouping and filtering live here as pure functions because they decide
 * what a reader can and cannot find. A search that quietly misses a file is
 * indistinguishable from not having the file, which is the hole Phase 4 exists
 * to close — so it is worth testing rather than trusting.
 */
import { cardKind } from "./source-format.ts";

export type LibrarySource = {
  id: string;
  kind: string;
  title: string;
  size_bytes: number | null;
  created_at: string;
  activities?: { kind: string }[] | null;
  /** A video's thumbnail, signed on the server (`lib/thumbnails.ts`); absent for everything else, and for a video whose frame could not be read. */
  thumbnail_url?: string | null;
  /**
   * Derived, not a column. A transcript hangs off the source directly rather
   * than being an activity — `activities.kind` only allows summary, quiz and
   * flashcards — so nothing else here would ever know one existed. The delete
   * confirm has to name it: deleting a recording without saying the transcript
   * goes too is the same untrue copy as naming a quiz that was never made,
   * only by omission.
   */
  has_transcript?: boolean;
  /** `pending` past two minutes (`lib/stuck-source.ts`): the row carries the neutral "Didn't finish" label. Derived on the server; absent means not stuck. */
  stuck?: boolean;
  /** `failed` (`lib/stuck-source.ts`): the row carries the neutral "Couldn't read it" label. Derived on the server; absent means not failed. */
  failed?: boolean;
};

/** The tabs, in the order the frame draws them. */
export const LIBRARY_TABS = [
  { value: "all", label: "All" },
  { value: "document", label: "Documents" },
  { value: "audio-video", label: "Audio & video" },
  { value: "recording", label: "Recordings" },
  { value: "link", label: "Links" },
] as const;

export type LibraryTab = (typeof LIBRARY_TABS)[number]["value"];

/**
 * Case- and punctuation-insensitive substring match on the title.
 *
 * Deliberately not fuzzy. A search that returns near-misses in a list ordered
 * by date makes the reader check every row to see whether the thing they want
 * is really there; an exact substring either finds it or says plainly that it
 * did not.
 */
export function matchesQuery(title: string, query: string): boolean {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  return title.toLowerCase().includes(needle);
}

export function filterSources(
  sources: LibrarySource[],
  tab: LibraryTab,
  query: string,
): LibrarySource[] {
  return sources.filter(
    (s) =>
      (tab === "all" || cardKind(s.kind) === tab) &&
      matchesQuery(s.title, query),
  );
}

export type LibraryGroup = { label: string; sources: LibrarySource[] };

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

function sameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

/**
 * "Today", then "Earlier this week", then the month.
 *
 * Only the first two labels come from the frame. The month-and-year band is a
 * date rather than copy, which is the point — it needed a third label and
 * inventing one would have been writing microcopy nobody designed.
 *
 * Groups keep the order they arrive in, so a caller that sorted newest-first
 * gets newest-first groups. Sorting here as well would hide a caller that
 * forgot to.
 */
export function groupSourcesByDate(
  sources: LibrarySource[],
  now: Date = new Date(),
): LibraryGroup[] {
  const groups: LibraryGroup[] = [];
  const byLabel = new Map<string, LibraryGroup>();

  const startOfToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
  );
  const weekAgo = startOfToday.getTime() - 6 * 24 * 60 * 60 * 1000;

  for (const source of sources) {
    const at = new Date(source.created_at);
    let label: string;

    if (Number.isNaN(at.getTime())) {
      label = "Undated";
    } else if (sameDay(at, now)) {
      label = "Today";
    } else if (at.getTime() >= weekAgo) {
      label = "Earlier this week";
    } else {
      label = `${MONTHS[at.getMonth()]} ${at.getFullYear()}`;
    }

    let group = byLabel.get(label);
    if (!group) {
      group = { label, sources: [] };
      byLabel.set(label, group);
      groups.push(group);
    }
    group.sources.push(source);
  }

  return groups;
}
