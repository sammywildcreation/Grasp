import type { Metadata } from "next";
import { LandingMotion } from "@/components/LandingMotion";
import {
  LandingAudience,
  LandingClosing,
  LandingFaq,
  LandingFooter,
  LandingHero,
  LandingHow,
  LandingNav,
  LandingPhones,
  LandingShowcase,
  LandingTools,
  LandingTrust,
} from "@/components/LandingSections";
import "./landing.css";

/**
 * `/` is the landing page (Sam, 7 Dec 2026), from the Figma frame "Grasp — One-page landing v4". The proxy sends a signed-in
 * visitor to Home before this renders (`rootDestination`), so what reaches here is a visitor with no session, and the page asks
 * nothing of one: it reads no cookies and no headers, so it is prerendered as a static page.
 *
 * LIGHT ONLY (Sam, 7 Dec 2026): the page is drawn in one theme, so its root carries `light`, the scope that holds the light tokens
 * whatever theme the visitor chose inside the product.
 */
export const metadata: Metadata = {
  title: "Grasp — Remember more of what you read",
  description:
    "Add a PDF, a recording or a link. Grasp writes a summary, a quiz and flashcards from it, and shows the page behind every point.",
};

export default function Root() {
  return (
    <div className="landing light flex min-h-full flex-col gap-3 bg-bg-weak-50 p-3 sm:gap-6 sm:p-6">
      <LandingMotion />
      <LandingNav />
      <main className="mx-auto flex w-full max-w-[1392px] flex-col gap-3 sm:gap-6">
        <LandingHero />
        <LandingShowcase />
        <LandingAudience />
        <LandingHow />
        <LandingTools />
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
