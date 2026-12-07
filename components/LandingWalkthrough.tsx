"use client";

import { useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { Icon } from "./Icon";
import {
  WALKTHROUGH,
  WALKTHROUGH_PHONE_BELOW,
  WALKTHROUGH_READY,
  chapterAt,
  chaptersOf,
  clock,
  type WalkthroughCut,
} from "@/lib/landing-walkthrough";

/**
 * The walkthrough player and its chapters ("How it works"), from the Figma frame "Grasp — One-page landing v4".
 *
 * The recording has a voice, so it never starts by itself: it plays when someone presses play or a chapter. It carries a captions
 * track of the same words, and the chapter sentences are on the page whether or not anything plays, so the section explains the
 * product to someone who never presses play. Without a recording (`WALKTHROUGH_READY` false) the picture is the still passed in,
 * the play control is disabled and the chapters are a list, not buttons: there is nothing to jump in.
 *
 * TWO CUTS. A phone plays the cut recorded on the phone layout, in an upright box; anything wider plays the desktop cut. Which one
 * is decided by the screen (`WALKTHROUGH_PHONE_BELOW`, the same width at which the box turns upright in CSS). The server cannot
 * know the screen, so it renders the desktop cut's times; nothing is fetched until play, so the swap costs a phone nothing.
 */
const QUERY = `(max-width: ${WALKTHROUGH_PHONE_BELOW - 1}px)`;
const watchWidth = (onChange: () => void) => {
  const query = window.matchMedia(QUERY);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
};

export function LandingWalkthrough({ still }: { still: ReactNode }) {
  const phone = useSyncExternalStore(
    watchWidth,
    () => window.matchMedia(QUERY).matches,
    () => false,
  );
  // Keyed by the cut: turning a tablet does not carry one film's time into the other.
  // The reveal is on this wrapper and not inside the player: the page's scroll reveal watches the elements that were there when
  // it started, and a player swapped in for the phone cut afterwards would never be told it had come into view.
  return (
    <div data-reveal="rise" className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,904fr)_minmax(0,336fr)]">
      <Player key={phone ? "phone" : "desktop"} cut={phone ? WALKTHROUGH.phone : WALKTHROUGH.desktop} still={still} />
    </div>
  );
}

function Player({ cut, still }: { cut: WalkthroughCut; still: ReactNode }) {
  const video = useRef<HTMLVideoElement>(null);
  const [started, setStarted] = useState(false);
  const [time, setTime] = useState(0);
  const chapters = chaptersOf(cut);
  const active = chapterAt(time, chapters);

  const play = (at?: number) => {
    const v = video.current;
    if (!v) return;
    if (at !== undefined) v.currentTime = at;
    setStarted(true);
    void v.play();
  };

  return (
    <>
      <div
        className="landing-card relative aspect-[390/844] h-[min(74svh,640px)] justify-self-center overflow-hidden bg-bg-weak-50 ring-1 ring-surface-inverse-text/20 sm:aspect-[904/572] sm:h-auto sm:w-full sm:justify-self-stretch"
      >
        {WALKTHROUGH_READY ? (
          <>
            <video
              ref={video}
              className="size-full object-cover"
              preload="none"
              playsInline
              controls={started}
              onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
              onEnded={() => setStarted(false)}
            >
              <source src={cut.webm} type="video/webm" />
              <source src={cut.mp4} type="video/mp4" />
              <track kind="captions" src={cut.captions} srcLang="en" label="English" default />
            </video>
            {/* The still before play. Both are in the page and CSS shows the one for this screen, so a phone never flashes the
                wide picture while the script wakes up; a hidden lazy image is not fetched. */}
            {!started ? (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={WALKTHROUGH.phone.poster} alt="" loading="lazy" decoding="async" className="absolute inset-0 size-full object-cover sm:hidden" />
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={WALKTHROUGH.desktop.poster} alt="" loading="lazy" decoding="async" className="absolute inset-0 hidden size-full object-cover sm:block" />
              </>
            ) : null}
          </>
        ) : (
          <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
            {still}
          </div>
        )}
        {!started ? (
          <>
            <span className="pointer-events-none absolute inset-0 bg-bg-overlay" aria-hidden="true" />
            <button
              type="button"
              disabled={!WALKTHROUGH_READY}
              onClick={() => play()}
              className="landing-play absolute left-1/2 top-1/2 flex -translate-x-1/2 -translate-y-1/2 items-center gap-2.5 whitespace-nowrap rounded-full bg-surface-inverse-text py-1.5 pl-1.5 pr-4 shadow-[0_12px_32px_rgba(0,0,0,0.25)] enabled:cursor-pointer sm:gap-3.5 sm:py-2 sm:pl-2 sm:pr-6"
            >
              <span className="grid size-9 shrink-0 place-items-center rounded-full bg-fill-primary text-text-on-primary sm:size-11">
                <Icon name="play" className="size-4" />
              </span>
              <span className="text-ui-label font-semibold text-text-on-primary sm:text-onest-semibold-sm">
                <span className="sm:hidden">Play</span>
                <span className="hidden sm:inline">Play the walkthrough</span>
              </span>
              <span className="text-small text-text-on-primary/70">{clock(cut.length)}</span>
            </button>
          </>
        ) : null}
      </div>

      <ol className="flex flex-col gap-1" aria-label="Chapters">
        {chapters.map((chapter, i) => {
          const on = i === active;
          const row = (
            <>
              <span className={`w-[3px] shrink-0 self-stretch rounded-full ${on ? "bg-orange-500" : ""}`} aria-hidden="true" />
              <span className={`w-[34px] shrink-0 text-caption font-medium leading-6 tabular-nums ${on ? "text-orange-500" : "text-surface-inverse-text/60"}`}>
                {clock(chapter.at)}
              </span>
              <span className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="text-onest-semibold-sm text-surface-inverse-text">{chapter.title}</span>
                <span className="text-small text-surface-inverse-text/60">{chapter.line}</span>
              </span>
            </>
          );
          const shape = `flex w-full gap-3.5 rounded-14 py-3 pl-3 pr-4 text-left ${on ? "bg-surface-inverse-text/10" : ""}`;
          return (
            <li key={chapter.title} aria-current={on ? "true" : undefined}>
              {WALKTHROUGH_READY ? (
                <button type="button" onClick={() => play(chapter.at)} className={`${shape} cursor-pointer transition-colors hover:bg-surface-inverse-text/10`}>
                  {row}
                </button>
              ) : (
                <div className={shape}>{row}</div>
              )}
            </li>
          );
        })}
      </ol>
    </>
  );
}
