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
 * The landing page: one public page that says what Grasp does, from the Figma frame "Grasp — One-page landing v2".
 *
 * It lives at /welcome and NOT at `/` on purpose. The root has a rule of its own (a signed-in visitor goes to Home, anyone
 * else to sign-in; lib/route-gate.ts) and changing where `/` leads is Sam's decision, not a side effect of adding a page.
 * Static: it reads no session and no data.
 */
export const metadata: Metadata = {
  title: "Grasp — Remember more of what you read",
  description:
    "Add a PDF, a recording or a link. Grasp writes a summary, a quiz and flashcards from it, and shows the page behind every point.",
};

export default function Welcome() {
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
