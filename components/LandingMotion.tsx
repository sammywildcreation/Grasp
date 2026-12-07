"use client";

import { useEffect } from "react";

/**
 * The landing page's scroll motion, in one place. It does three things and draws nothing:
 *
 * 1. marks the page as scripted (`.landing-motion`), which is the only thing that lets landing.css hide an element before it is
 *    revealed, so a page whose script never runs shows everything;
 * 2. adds `is-in` to each `[data-reveal]` element the first time it comes into view;
 * 3. hides the nav while the reader scrolls down and brings it back when they scroll up.
 *
 * No library: an IntersectionObserver and one passive scroll listener.
 */
export function LandingMotion() {
  useEffect(() => {
    const root = document.querySelector<HTMLElement>(".landing");
    if (!root) return;
    root.classList.add("landing-motion");

    const targets = [...root.querySelectorAll<HTMLElement>("[data-reveal]")];
    const seen = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          entry.target.classList.add("is-in");
          seen.unobserve(entry.target);
        }
      },
      { rootMargin: "0px 0px -12% 0px", threshold: 0.08 },
    );
    for (const el of targets) seen.observe(el);

    const nav = root.querySelector<HTMLElement>(".landing-nav");
    let last = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      if (nav) nav.dataset.hidden = y > last && y > 480 ? "true" : "false";
      last = y;
    };
    window.addEventListener("scroll", onScroll, { passive: true });

    return () => {
      seen.disconnect();
      window.removeEventListener("scroll", onScroll);
      root.classList.remove("landing-motion");
    };
  }, []);

  return null;
}
