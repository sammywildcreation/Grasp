"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { authCopy } from "@/lib/auth/messages";

/**
 * The three lines on the auth panel, cycling.
 *
 * **Auto-advancing content is a WCAG 2.2.2 obligation, not a polish item.**
 * Anything that moves for longer than five seconds has to be pausable, so:
 * it stops on hover, it stops on keyboard focus, and under
 * `prefers-reduced-motion` it never starts. The dots are real buttons, which
 * is what makes the keyboard half of that reachable — focusing one pauses the
 * cycle, and that is the pause mechanism a keyboard user has.
 *
 * **The slides are stacked in one grid cell.** All three occupy
 * `col-start-1 row-start-1`, so the cell is as tall as the tallest of them and
 * the panel cannot jump as it cycles. Cross-fade by opacity, never a
 * transform: sliding is both motion nobody asked for and a layout the grid
 * would have to give up.
 *
 * **Nothing here moves focus or the page.** No `focus()`, no
 * `scrollIntoView`, and no layout change on a slide change — a carousel that
 * steals the caret out of a password field is worse than no carousel.
 *
 * The frame draws four dots. There are three slides, so there are three dots;
 * a fourth would point at a slide that does not exist.
 */

const SLIDES = authCopy.panel.slides;

/** Long enough to read two short lines without becoming a wait. */
const INTERVAL_MS = 6000;

const REDUCED = "(prefers-reduced-motion: reduce)";

function subscribe(onChange: () => void) {
  const query = window.matchMedia(REDUCED);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

/**
 * `useSyncExternalStore` rather than an effect that sets state: the same
 * reasoning as the theme store. It also gives the server a definite answer
 * (false) instead of a flash of the wrong behaviour.
 */
function usePrefersReducedMotion() {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(REDUCED).matches,
    () => false,
  );
}

export function AuthCarousel() {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const reducedMotion = usePrefersReducedMotion();

  // A timeout keyed on the current slide, not one interval: choosing a slide
  // by hand should give a full turn to read it, rather than however much was
  // left of somebody else's tick.
  useEffect(() => {
    if (paused || reducedMotion) return;
    const id = window.setTimeout(
      () => setIndex((i) => (i + 1) % SLIDES.length),
      INTERVAL_MS,
    );
    return () => window.clearTimeout(id);
  }, [index, paused, reducedMotion]);

  return (
    <div
      role="group"
      aria-roledescription="carousel"
      aria-label="What Grasp does"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      // Capture, so focus landing on a dot inside counts as focus here.
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={() => setPaused(false)}
    >
      {/* One grid cell, three slides in it. The cell takes the height of the
          tallest, so the panel never resizes mid-cycle. */}
      <div className="grid">
        {SLIDES.map((slide, i) => (
          <div
            key={slide.headline}
            role="group"
            aria-roledescription="slide"
            aria-label={`${i + 1} of ${SLIDES.length}`}
            // Inactive slides are painted but not read out, and carry nothing
            // focusable, so nothing is reachable behind the visible one.
            aria-hidden={i !== index}
            className={`col-start-1 row-start-1 transition-opacity duration-500 motion-reduce:transition-none ${
              i === index ? "opacity-100" : "opacity-0"
            }`}
          >
            <p className="text-section font-sans font-semibold text-text-white-0">
              {slide.headline}
            </p>
            {/* Body size, so it takes text/on-primary: white on orange/500 is
                3.16:1, which fails AA for normal text. The 24px headline above
                stays white: at 24px it is large text, where AA asks for 3:1.
                See "The primary action is orange/500" in CLAUDE.md. */}
            <p className="mt-3 text-body font-sans text-text-on-primary">
              {slide.body}
            </p>
          </div>
        ))}
      </div>

      <div className="mt-8 flex items-center justify-center gap-2">
        {SLIDES.map((slide, i) => (
          <button
            key={slide.headline}
            type="button"
            aria-label={slide.headline}
            aria-current={i === index ? "true" : undefined}
            onClick={() => setIndex(i)}
            className={`h-2.5 rounded-full transition-[width,background-color] duration-300 motion-reduce:transition-none ${
              i === index ? "w-6 bg-text-white-0" : "w-2.5 bg-text-white-0/40"
            }`}
          />
        ))}
      </div>
    </div>
  );
}
