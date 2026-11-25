/**
 * The Profile section's rules (Settings slice 2, 25 Nov 2026, Sam's rulings). Pure, so the form, the server action and the tests read one answer.
 *
 * THREE fields: the picture, Full Name (editable) and Email (read-only, for everyone). Gender, phone and address are out entirely (ruled). Email change
 * is NOT built (ruled: two inboxes, two codes, an unbuilt in-between state and a template that is still a link, for something almost no tester will do).
 */

/** The longest Full Name, in characters. Chosen 25 Nov 2026: real names run to about 60 at the long end; 80 leaves room and still fits a sidebar row. */
export const NAME_MAX = 80;

export type NameCheck = { ok: true; name: string } | { ok: false; reason: "empty" | "too_long" };

/** Trim and collapse runs of whitespace (a name typed with a double space is one name), then say whether it can be kept. */
export function checkName(raw: unknown): NameCheck {
  const name = String(raw ?? "").replace(/\s+/g, " ").trim();
  if (name.length === 0) return { ok: false, reason: "empty" };
  // Characters, not UTF-16 units: an emoji or a letter with a combining mark is one thing to the reader.
  if ([...name].length > NAME_MAX) return { ok: false, reason: "too_long" };
  return { ok: true, name };
}

/** Cut a name to the cap without refusing it: what signing up does, so a Google name or a pasted essay never blocks an account. */
export function clipName(raw: unknown): string {
  return [...String(raw ?? "").replace(/\s+/g, " ").trim()].slice(0, NAME_MAX).join("");
}

/** The picture. The upload is PNG or JPEG, at least 400 by 400; the browser crops it to a centred square and resizes it to 512 before it leaves the machine. */
export const AVATAR_MIN = 400;
export const AVATAR_SIZE = 512;
export const AVATAR_TYPES = ["image/png", "image/jpeg"] as const;
/** What the prepared picture is sent as. It is always a JPEG: a 512 square is tens of kilobytes. */
export const AVATAR_MIME = "image/jpeg";
/** The bucket refuses anything bigger (the migration sets the same number); a prepared 512 JPEG is nowhere near it. */
export const AVATAR_MAX_BYTES = 1_000_000;
export const AVATAR_BUCKET = "avatars";
/** How long a signed picture URL lasts. The layout is not re-rendered on navigation, so a long session outlives a short one; the picture falls back to initials if it does lapse. */
export const AVATAR_URL_SECONDS = 24 * 60 * 60;

export type AvatarCheck = { ok: true } | { ok: false; reason: "type" | "small" };

export function checkAvatarSource(type: string, width: number, height: number): AvatarCheck {
  if (!(AVATAR_TYPES as readonly string[]).includes(type)) return { ok: false, reason: "type" };
  if (width < AVATAR_MIN || height < AVATAR_MIN) return { ok: false, reason: "small" };
  return { ok: true };
}

/** The centred square of a width by height picture: where to start reading and how many pixels a side. */
export function squareCrop(width: number, height: number): { sx: number; sy: number; side: number } {
  const side = Math.min(width, height);
  return { sx: Math.floor((width - side) / 2), sy: Math.floor((height - side) / 2), side };
}

/** An avatar object path belongs to this user and is one of the paths a ticket hands out: `{user}/{digits}.jpg`. Nothing else is ever stored. */
export function isAvatarPath(path: unknown, userId: string): path is string {
  return typeof path === "string" && path.startsWith(`${userId}/`) && /^[0-9a-f-]{36}\/\d{10,16}\.jpg$/.test(path);
}

/** The words (the frame's own, and these mine, flagged). */
export const PROFILE_COPY = {
  title: "Profile Settings",
  picture: "Upload Image",
  pictureHint: "Min 400x400px, PNG or JPEG",
  upload: "Upload",
  remove: "Remove",
  fullName: "Full Name",
  email: "Email Address",
  discard: "Discard",
  save: "Save Changes",
  saving: "Saving…",
  saved: "Saved",
  badType: "Use a PNG or JPEG picture.",
  tooSmall: "That picture is under 400 by 400 pixels. Choose a bigger one.",
  unreadable: "Grasp couldn't open that picture. Try another.",
  nameEmpty: "Enter your name.",
  saveFailed: "Couldn't save your changes. Try again.",
  signedOut: "You've been signed out. Sign in again to save.",
} as const;
