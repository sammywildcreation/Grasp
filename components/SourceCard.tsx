import { Button } from "./Button";
import { Card } from "./Card";
import { Chip } from "./Chip";
import { Icon, type IconName } from "./Icon";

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
}: {
  kind: SourceKind;
  name: string;
  size: string;
  date: string;
  activities?: Activity[];
}) {
  const { icon, label } = kinds[kind];

  return (
    <Card className="flex w-full flex-col gap-3 p-4">
      <div className="flex h-32 items-center justify-center rounded-12 bg-bg-weak-50 text-text-soft-400">
        <Icon name={icon} className="size-10" />
      </div>

      <div className="flex min-w-0 items-center gap-2 text-text-strong-950">
        <Icon name={icon} className="size-4 text-text-soft-400" />
        <span className="truncate text-ui-label">{name}</span>
      </div>
      <p className="-mt-2 text-caption text-text-soft-400">{label}</p>

      {activities.length > 0 ? (
        <div className="flex flex-wrap gap-1.5">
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

      <Button variant="inverse" className="w-full">
        Open
      </Button>
    </Card>
  );
}
