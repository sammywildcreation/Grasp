import Link from "next/link";
import { Button } from "./Button";
import { Card } from "./Card";
import { Chip } from "./Chip";
import { Icon, type IconName } from "./Icon";
import { FAILED_LABEL, STUCK_LABEL } from "@/lib/stuck-source";

/**
 * Source card, measured off the Library block on "Dashboard — library reworked".
 *
 * A source is one of four kinds. The icons are the exported glyphs the frames
 * use for each kind, and the type labels are the design's own words — which are
 * not consistent between the dashboard cards ("Documents", "Audio & video") and
 * the Library filter tabs ("Document", "Video & Audio", "Recording", "Links").
 * The card labels are used here; the mismatch is a question for Sam.
 *
 * Activity chips show what has been made from the source. Only the latest
 * activity of each kind is ever kept, so a source carries at most one of each.
 *
 * Open is a link, not a button. It is the route to a source, and a card that
 * cannot be opened is how a document disappears: before Phase 4 the only way
 * to reach an existing source was the sidebar's five most recent, so anything
 * older had no route from anywhere in the app.
 *
 * Cover art is 135px on desktop and 120px on mobile, per the Mobile section of
 * CLAUDE.md.
 */
export type SourceKind = "document" | "audio-video" | "recording" | "link";

const kinds: Record<SourceKind, { icon: IconName; label: string }> = {
  document: { icon: "file-02", label: "Documents" },
  "audio-video": { icon: "play-list", label: "Audio & video" },
  recording: { icon: "mic-02", label: "Recording" },
  link: { icon: "link-05", label: "Links" },
};

export type Activity = "Transcript" | "Summary" | "Quiz" | "Flashcards";

export function SourceCard({
  kind,
  name,
  size,
  date,
  activities = [],
  href,
  thumbnail = null,
  stuck = false,
  failed = false,
}: {
  kind: SourceKind;
  name: string;
  size: string;
  date: string;
  activities?: Activity[];
  /** Omit only in the gallery, where there is nothing to open. */
  href?: string;
  /** A video's thumbnail: the one frame Grasp kept. Shown where the icon is; a source with none keeps its icon. */
  thumbnail?: string | null;
  /** `pending` past two minutes (`lib/stuck-source.ts`): the card says so, in the neutral chip (23 Nov 2026). Never red. */
  stuck?: boolean;
  /** `failed` (`lib/stuck-source.ts`): the card says "Couldn't read it" in the same neutral chip. Never red. */
  failed?: boolean;
}) {
  const { icon, label } = kinds[kind];

  return (
    <Card className="flex w-full flex-col gap-3 p-4">
      <div className="flex h-30 items-center justify-center overflow-hidden rounded-12 bg-bg-weak-50 text-text-soft-400 sm:h-[135px]">
        {thumbnail ? (
          // eslint-disable-next-line @next/next/no-img-element -- a signed, private storage URL: next/image would need its optimiser to reach it
          <img src={thumbnail} alt="" className="size-full object-cover" />
        ) : (
          <Icon name={icon} className="size-10" />
        )}
      </div>

      <div className="flex min-w-0 items-center gap-2 text-text-strong-950">
        <Icon name={icon} className="size-4 text-text-soft-400" />
        <span className="truncate text-ui-label">{name}</span>
      </div>
      <p className="-mt-2 text-caption text-text-sub-600">{label}</p>

      {activities.length > 0 || stuck || failed ? (
        <div className="flex flex-wrap gap-1.5">
          {stuck ? <Chip>{STUCK_LABEL}</Chip> : null}
          {failed ? <Chip>{FAILED_LABEL}</Chip> : null}
          {activities.map((activity) => (
            <Chip key={activity}>{activity}</Chip>
          ))}
        </div>
      ) : null}

      <div className="flex items-center justify-between">
        <span className="text-ui-label text-text-strong-950">{size}</span>
        <span className="flex items-center gap-1 text-caption text-text-sub-600">
          <Icon name="calendar-03" className="size-4" />
          {date}
        </span>
      </div>

      {href ? (
        <Link
          href={href}
          className="flex h-9 w-full items-center justify-center rounded-10 bg-surface-inverse text-ui-label text-surface-inverse-text transition-colors hover:bg-hover-strong"
        >
          Open
        </Link>
      ) : (
        <Button variant="inverse" className="w-full" disabled>
          Open
        </Button>
      )}
    </Card>
  );
}
