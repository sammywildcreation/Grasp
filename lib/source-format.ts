/**
 * How a source reads on a card: its size and its age.
 *
 * Both are pure and both take the reference point as an argument, because a
 * function that reads the clock cannot be tested and these have to be right —
 * a file card that says the wrong size or the wrong day is the same class of
 * error as a wrong page number, just quieter.
 */

/**
 * Binary units, because MAX_UPLOAD_BYTES is 50 * 1024 * 1024 and the upload
 * screen says "up to 50MB". If this counted in thousands, a file the uploader
 * rejected at 50MB would display as 52.4MB and the two screens would disagree
 * about the same file.
 */
export function formatBytes(bytes: number | null | undefined): string {
  if (bytes == null || !Number.isFinite(bytes) || bytes < 0) return "";
  if (bytes < 1024) return `${Math.round(bytes)} B`;

  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;

  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(1)} MB`;

  return `${(mb / 1024).toFixed(1)} GB`;
}

const DAY_NAMES = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

/**
 * "2 hours ago", then "Monday", then a date — which is what the frames show
 * across the three cards on the dashboard.
 *
 * The weekday band stops at six days on purpose: at seven, "Monday" could mean
 * either of two Mondays, and a label that can mean two things is worse than a
 * date. The date is written explicitly rather than through toLocaleDateString,
 * so the server and the browser cannot disagree about it — this renders on the
 * server today, and a hydration mismatch on a date is a bug that only shows up
 * for readers in another timezone.
 */
export function formatSourceDate(
  iso: string | null | undefined,
  now: Date = new Date(),
): string {
  if (!iso) return "";
  const then = new Date(iso);
  if (Number.isNaN(then.getTime())) return "";

  const seconds = Math.floor((now.getTime() - then.getTime()) / 1000);
  if (seconds < 0) return "Just now"; // clock skew, not the future
  if (seconds < 60) return "Just now";

  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? "" : "s"} ago`;

  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? "" : "s"} ago`;

  const days = Math.floor(hours / 24);
  if (days < 7) return DAY_NAMES[then.getDay()];

  const dd = String(then.getDate()).padStart(2, "0");
  const mm = String(then.getMonth() + 1).padStart(2, "0");
  return `${dd}/${mm}/${then.getFullYear()}`;
}

/**
 * The database has five kinds; the card draws four. Audio and video share a
 * card because they share a label in the design — "Audio & video".
 */
export function cardKind(
  kind: string,
): "document" | "audio-video" | "recording" | "link" {
  if (kind === "audio" || kind === "video") return "audio-video";
  if (kind === "recording") return "recording";
  if (kind === "link") return "link";
  return "document";
}
