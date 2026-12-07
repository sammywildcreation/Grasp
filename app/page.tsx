import type { Metadata } from "next";
import { LandingMotion } from "@/components/LandingMotion";
import {
  LandingAudience,
  LandingClosing,
  LandingFaq,
  LandingFooter,
  LandingHero,
  LandingNav,
  LandingPhones,
  LandingShowcase,
  LandingSteps,
  LandingTools,
  LandingTrust,
} from "@/components/LandingSections";
import "./landing.css";

/**
 * `/` is the landing page (Sam, 7 Dec 2026), from the Figma frame "Grasp — One-page landing v2". The proxy sends a signed-in
 * visitor to Home before this renders (`rootDestination`), so what reaches here is a visitor with no session, and the page asks
 * nothing of one: it reads no cookies and no headers, so it is prerendered as a static page.
 */
export const metadata: Metadata = {
  title: "Grasp — Remember more of what you read",
  description:
    "Add a PDF, a recording or a link. Grasp writes a summary, a quiz and flashcards from it, and shows the page behind every point.",
};

export default function Root() {
  return (
    <div className="landing flex min-h-full flex-col gap-3 bg-bg-weak-50 p-3 sm:gap-6 sm:p-6">
      <LandingMotion />
      <LandingNav />
      <main className="mx-auto flex w-full max-w-[1392px] flex-col gap-3 sm:gap-6">
        <LandingHero />
        <LandingShowcase />
        <LandingAudience />
        <LandingTools />
        <LandingSteps />
        <LandingPhones />
        <LandingTrust />
        <LandingFaq />
        <LandingClosing />
      </main>
      <div className="mx-auto w-full max-w-[1392px]">
        <LandingFooter />
      </div>
    </div>
  );
}
