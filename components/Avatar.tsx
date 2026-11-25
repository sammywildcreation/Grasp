"use client";

import { useEffect, useRef, useState } from "react";

/**
 * The person's picture, or their initials when there is none (Settings slice 2, 25 Nov 2026): one disc used by the sidebar's account row, the account
 * menu's trigger, the phone's top bar and the Profile section, so they cannot disagree. The initials disc is exactly what every one of them drew
 * before there was a picture (`purple/200`, the avatar accent, with the name's initials), and it stays for everyone who has not uploaded.
 *
 * The picture is a signed URL that lapses (a day), and the layout is not re-rendered on navigation, so a long session can outlive it: a picture that
 * fails to load falls back to the initials rather than showing a broken image. Decorative (`alt=""`): the name is always beside it in words.
 */
export function Avatar({
  initials,
  url,
  className = "size-11",
  textClass = "text-ui-label",
}: {
  initials: string;
  url?: string | null;
  /** The size, as classes. */
  className?: string;
  textClass?: string;
}) {
  const [failed, setFailed] = useState<string | null>(null);
  const image = useRef<HTMLImageElement>(null);
  // A picture that fails on a server-rendered page can fail BEFORE React has attached `onError`, so the event is never heard. Looking again once mounted
  // catches that case: an image that has finished loading with no width never loaded.
  useEffect(() => {
    const el = image.current;
    if (url && el && el.complete && el.naturalWidth === 0) setFailed(url);
  }, [url]);
  const showImage = Boolean(url) && failed !== url;
  return (
    <span
      aria-hidden="true"
      className={`relative flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-purple-200 text-text-strong-950 ${textClass} ${className}`}
    >
      {showImage ? (
        // eslint-disable-next-line @next/next/no-img-element -- a private signed URL that changes and is already 512px: next/image would only add a proxy hop
        <img ref={image} src={url ?? undefined} alt="" className="size-full object-cover" onError={() => setFailed(url ?? null)} data-avatar-image />
      ) : (
        initials
      )}
    </span>
  );
}

/** "Samuel Balogun" gives "SB": the first letter of the first two words. One place, so every disc reads the same. */
export function initialsOf(name: string): string {
  return name
    .split(" ")
    .map((part) => part[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();
}
