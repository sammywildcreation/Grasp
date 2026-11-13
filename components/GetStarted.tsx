"use client";

import Image from "next/image";
import { Button } from "./Button";
import { FeatureIcon, type Feature } from "./FeatureIcon";
import { useUnitWords } from "./SourceUnit";

/**
 * A tool's home screen: a blob, a headline, one sentence and one button, with the
 * tool's history card pinned to the bottom when there is something to open. From
 * "Master Memory with Smart Flashcards" (380:17388), "Generate Quiz" (380:14966) and
 * "Generate Summary" (6012:9274). One component for all three tools.
 *
 * `onStart` is whatever the tool's first step is: the setup form for a quiz or a
 * deck, generating straight away for a summary (it has nothing to configure).
 *
 * The button is `primary`, the black action button. The subtitle is `text/sub-600`.
 *
 * `art` is the blob. For quiz and summary the blob is a plain gradient and the
 * tool's glyph is drawn over it (`icon`, 58px as in the frames, in `art-ink`); the
 * flashcards export has its glyph baked in, so it carries none.
 */
export type StartArt = {
  light: string;
  dark: string;
  /** The picture's own pixel size, which is also its size on screen. */
  size?: number;
  /** The glyph to draw over a plain blob. */
  icon?: Feature;
};

export function StartBlob({ art }: { art: StartArt }) {
  const size = art.size ?? 149;
  return (
    <span className="relative flex shrink-0 items-center justify-center" style={{ width: size, height: size }}>
      <Image src={art.light} alt="" width={size} height={size} priority className="dark:hidden" />
      <Image src={art.dark} alt="" width={size} height={size} priority className="hidden dark:block" />
      {art.icon ? (
        <FeatureIcon
          feature={art.icon}
          className="absolute left-1/2 top-1/2 size-14.5 -translate-x-1/2 -translate-y-1/2 text-art-ink"
        />
      ) : null}
    </span>
  );
}

export function GetStarted({
  art,
  heading,
  subtitle,
  cta,
  onStart,
  history,
}: {
  art: StartArt;
  heading: string;
  subtitle: string;
  cta: string;
  onStart?: () => void;
  /** The tool's history card, or null when there is nothing earlier to open. */
  history?: React.ReactNode;
}) {
  // Pasted text says "part" where a document says "page" (12 Nov 2026).
  const w = useUnitWords();
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-1 flex-col items-center justify-center gap-6 py-6 text-center">
        <StartBlob art={art} />
        <div className="flex w-full flex-col items-center gap-2">
          <h3 className="max-w-92.75 text-cal-2xl text-text-strong-950">{w(heading)}</h3>
          <p className="max-w-104 text-body text-text-sub-600">{w(subtitle)}</p>
        </div>
        <Button onClick={onStart}>{cta}</Button>
      </div>
      {history ? <div className="shrink-0 pt-4">{history}</div> : null}
    </div>
  );
}
