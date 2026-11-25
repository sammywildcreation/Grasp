"use client";

import { AVATAR_MIME, AVATAR_SIZE, checkAvatarSource, squareCrop } from "@/lib/profile";

/**
 * Prepare a chosen picture for upload (Settings slice 2): check it, crop it to a centred square and resize it to 512 by 512, as a JPEG, IN THE
 * BROWSER, so the bytes that are thrown away never cross a Lagos user's connection (the same reason the audio compressor exists). A 12-megapixel
 * photo becomes tens of kilobytes. There is no crop picker (none is drawn): the centre is what is kept. A PNG with transparency is laid on white
 * first, because a JPEG has no transparency and the default would be black.
 */
export type PreparedAvatar =
  | { ok: true; blob: Blob; previewUrl: string }
  | { ok: false; reason: "type" | "small" | "unreadable" };

export async function prepareAvatar(file: File): Promise<PreparedAvatar> {
  const typeOk = checkAvatarSource(file.type, Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER);
  if (!typeOk.ok) return { ok: false, reason: "type" };
  let bitmap: ImageBitmap;
  try {
    // Honours the file's own orientation (a phone photo taken sideways).
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    return { ok: false, reason: "unreadable" };
  }
  try {
    const size = checkAvatarSource(file.type, bitmap.width, bitmap.height);
    if (!size.ok) return { ok: false, reason: size.reason };
    const { sx, sy, side } = squareCrop(bitmap.width, bitmap.height);
    const canvas = document.createElement("canvas");
    canvas.width = AVATAR_SIZE;
    canvas.height = AVATAR_SIZE;
    const ctx = canvas.getContext("2d");
    if (!ctx) return { ok: false, reason: "unreadable" };
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, AVATAR_SIZE, AVATAR_SIZE);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(bitmap, sx, sy, side, side, 0, 0, AVATAR_SIZE, AVATAR_SIZE);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, AVATAR_MIME, 0.85));
    if (!blob) return { ok: false, reason: "unreadable" };
    return { ok: true, blob, previewUrl: URL.createObjectURL(blob) };
  } finally {
    bitmap.close();
  }
}
