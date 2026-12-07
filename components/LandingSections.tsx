import type { CSSProperties, ReactNode } from "react";
import Link from "next/link";
import { Icon } from "./Icon";
import { Logo } from "./Logo";
import { LandingFaqItem, LandingFlashcardDemo, LandingQuizDemo, LandingTimer } from "./LandingDemos";
import {
  LandingAppMock,
  LandingGlass,
  LandingPageChip,
  LandingPhoneHome,
  LandingPhonePage,
  LandingPhoneSummary,
  LandingSummaryPoints,
  LandingWave,
} from "./LandingMocks";
import { LandingWalkthrough } from "./LandingWalkthrough";

/**
 * The landing page's sections, top to bottom, from the Figma frame "Grasp — One-page landing v4" (6451:3935), which is Sam's own
 * edit of the reviewed v3 (7 Dec 2026). The hero, the showcase, the audience cards, the phones and the closing came from v2 and
 * were kept; the cards in the hero, "How it works", Features, Trust and the FAQ are v4's.
 *
 * "Get started" is WHITE on fill/primary here, as v4 draws it (Sam changed it back from the dark ink v3 had). That is 3.16:1 and
 * it is the landing page's own ruling: the product's buttons keep text/on-primary.
 *
 * WHERE THE BUILD DEPARTS FROM THE FRAME, each because of a rule this repo already has:
 * - The examples are the sample document's and other professional subjects, never school science.
 * - A link is "a link", read as a web page. Nothing says YouTube, and the FAQ says what a video page gives.
 * - Nothing offers to answer questions about a source, and nothing says a transcript can be edited (neither is built).
 * - The line about file types is the product's own: "PDF, DOCX or TXT, up to 20MB."
 * - The footer has no Privacy or Terms link: there are no such pages yet, and a link that opens nothing is not shipped.
 */

const d = (ms: number) => ({ "--d": `${ms}ms` }) as CSSProperties;

function Photo({ src, alt, className = "", reveal = true }: { src: string; alt: string; className?: string; reveal?: boolean }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      loading="lazy"
      decoding="async"
      data-reveal={reveal ? "settle" : undefined}
      className={`size-full object-cover ${className}`}
    />
  );
}

const primary =
  "inline-flex items-center justify-center rounded-full bg-fill-primary font-semibold text-surface-inverse-text transition-colors hover:bg-hover-primary active:translate-y-px";
const secondary =
  "inline-flex items-center justify-center rounded-full bg-bg-weak-50 font-semibold text-text-strong-950 transition-colors hover:bg-hover-weak active:translate-y-px";

const NAV = [
  { href: "#how", label: "How it works" },
  { href: "#features", label: "Features" },
  { href: "#faq", label: "FAQ" },
];

export function LandingNav() {
  return (
    <header className="landing-nav sticky top-3 z-40 mx-auto w-full max-w-[1120px] px-1 sm:top-5">
      <div className="flex items-center justify-between gap-2 rounded-full border border-stroke-soft-200 bg-bg-white-0/90 py-2 pl-3 pr-2 sm:gap-3 sm:pl-4 shadow-[0_8px_24px_-8px_rgba(0,0,0,0.18)] backdrop-blur">
        <Link href="/" className="flex items-center gap-2" aria-label="Grasp">
          <Logo className="size-8" />
          <span className="landing-title text-cal-xl text-text-strong-950">Grasp</span>
        </Link>
        <nav aria-label="Sections" className="hidden items-center gap-1 md:flex">
          {NAV.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="rounded-full px-4 py-2 text-ui-label text-text-sub-600 transition-colors hover:bg-hover-weak hover:text-text-strong-950"
            >
              {item.label}
            </a>
          ))}
        </nav>
        <div className="flex shrink-0 items-center gap-0.5 sm:gap-1.5">
          <Link href="/login" className="flex min-h-11 items-center rounded-full px-2.5 text-ui-label text-text-strong-950 transition-colors hover:bg-hover-weak sm:px-4">
            Sign in
          </Link>
          <Link href="/register" className={`${primary} min-h-11 px-4 text-ui-label sm:px-5`}>
            Get started
          </Link>
        </div>
      </div>
    </header>
  );
}

/**
 * The seven cards under the headline: what you can add, and one thing you can do with it (Read aloud). Each is a small drawing,
 * the name and one line. The drawings are Sam's, exported from the frame; `art` is where each sits in its 180 by 84 well.
 * x and y are the card's CENTRE, measured from the centre card's, and r its tilt, all read off the frame.
 */
type FanCard = {
  key: string;
  title: string;
  note: string;
  short: string;
  x: number;
  y: number;
  r: number;
  width: number;
  art: { left: number; top: number; width: number; height: number };
  label?: { text: string; className: string };
};

const FAN: FanCard[] = [
  { key: "link", title: "Link", note: "Any web page, read as an article.", short: "Any web page", x: -514, y: 59.5, r: -14, width: 126, art: { left: 25.8, top: 21.55, width: 124.561, height: 66.9515 } },
  { key: "video", title: "Video", note: "Training and talks, with chapters you can jump to.", short: "Training and talks", x: -341, y: 34.8, r: -9, width: 126, art: { left: 31.23, top: 20.97, width: 106.31, height: 47.2489 } },
  { key: "audio", title: "Audio", note: "Meetings and lectures, written out and split into chapters.", short: "Meetings and lectures", x: -170.4, y: 19.6, r: -4, width: 126, art: { left: 32.91, top: 18.61, width: 105.061, height: 46.6936 } },
  {
    key: "pdf",
    title: "PDF",
    note: "Reports, papers and books, with the page behind every point.",
    short: "Reports, papers and books",
    x: 0,
    y: 0,
    r: 0,
    width: 150,
    art: { left: 27, top: 15, width: 138, height: 74.175 },
    label: { text: "Page 8", className: "left-[99px] top-[59px] w-[34.5px] text-center text-[7.5px] leading-[9px] text-text-strong-950" },
  },
  { key: "read-aloud", title: "Read aloud", note: "Have a document read to you while the text follows along.", short: "Hear it read to you", x: 165.5, y: 24.9, r: 4, width: 150, art: { left: 35.21, top: 17.71, width: 107.924, height: 47.9662 } },
  {
    key: "record",
    title: "Record",
    note: "Record live and get the transcript when you stop.",
    short: "Record it live",
    x: 325.3,
    y: 61.3,
    r: 9,
    width: 150,
    art: { left: 36.94, top: 25.66, width: 110.144, height: 44.4682 },
    label: { text: "12:54", className: "left-[19px] top-[29.5px] text-[10px] leading-3 text-text-sub-600" },
  },
  { key: "paste", title: "Paste", note: "Paste text you already have.", short: "Text you already have", x: 484, y: 100.1, r: 14, width: 172, art: { left: 33.47, top: 16.64, width: 112.648, height: 50.0656 } },
];

export function LandingHero() {
  return (
    <section className="landing-section relative -mt-[74px] overflow-hidden bg-bg-white-0 pt-[136px] sm:-mt-[86px] sm:pt-[180px]">
      <div className="landing-glow pointer-events-none absolute inset-x-0 top-0 h-[520px]" aria-hidden="true" />
      <div className="relative flex flex-col items-center gap-6 px-5 text-center sm:gap-7">
        <h1 className="landing-hero-title text-text-strong-950">
          <span className="landing-in block" style={d(60)}>
            Remember more of
          </span>
          <span className="landing-in block text-orange-500" style={d(160)}>
            what you read.
          </span>
        </h1>
        <p className="landing-in max-w-[620px] text-body text-text-sub-600 sm:text-onest-regular-md" style={d(280)}>
          Add a PDF, a recording or a link. Grasp writes a summary, a quiz and flashcards from it, and shows the page behind
          every point.
        </p>
        <div className="landing-in flex w-full flex-col gap-2.5 sm:w-auto sm:flex-row" style={d(360)}>
          <Link href="/register" className={`${primary} min-h-14 px-7 text-onest-semibold-sm`}>
            Get started
          </Link>
          <a href="#how" className={`${secondary} min-h-14 px-7 text-onest-semibold-sm`}>
            See how it works
          </a>
        </div>
        <p className="landing-in text-small text-text-sub-600" style={d(440)}>
          Works with PDF, DOCX and TXT files, audio and video, links and live recordings.
        </p>
      </div>

      <ul className="landing-fan relative mt-10 sm:mt-14" aria-label="What you can add">
        {FAN.map((card, i) => (
          <li
            key={card.key}
            className="landing-fan-card"
            style={{ "--x": `${card.x}px`, "--y": `${card.y}px`, "--r": `${card.r}deg`, "--tw": `${card.width}px`, "--d": `${360 + Math.abs(i - 3) * 70}ms`, "--i": i } as CSSProperties}
          >
            <div className="landing-card flex flex-col gap-2.5 bg-bg-white-0 p-3 text-left shadow-[0_18px_36px_-8px_rgba(14,18,27,0.12)] ring-1 ring-stroke-soft-200">
              <span className="landing-fan-pic bg-bg-weak-50" aria-hidden="true">
                <span>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={`/landing/cards/${card.key}.svg`}
                    alt=""
                    width={card.art.width}
                    height={card.art.height}
                    className="absolute max-w-none"
                    style={{ left: card.art.left, top: card.art.top, width: card.art.width, height: card.art.height }}
                  />
                  {card.label ? <span className={`absolute whitespace-nowrap font-medium ${card.label.className}`}>{card.label.text}</span> : null}
                </span>
              </span>
              <span className="landing-fan-text flex flex-col gap-1 px-1 pb-1.5">
                <span className="text-onest-semibold-sm text-text-strong-950">{card.title}</span>
                <span className="text-caption leading-[18px] text-text-sub-600">
                  <span className="landing-fan-long">{card.note}</span>
                  <span className="landing-fan-short">{card.short}</span>
                </span>
              </span>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function LandingShowcase() {
  return (
    <section className="landing-section overflow-hidden bg-surface-inverse px-4 py-16 text-surface-inverse-text sm:px-12 sm:py-24">
      <div className="mx-auto flex max-w-[760px] flex-col items-center gap-5 text-center">
        <h2 data-reveal="head" className="landing-title text-cal-4xl sm:text-cal-5xl lg:text-cal-7xl">Grasp works beside the source you&apos;re reading</h2>
        <p className="max-w-[560px] text-body text-surface-inverse-text/75 sm:text-onest-regular-md">
          Pick a summary, a quiz or flashcards from the panel next to your source. Grasp keeps writing while you read.
        </p>
      </div>
      <div className="relative mx-auto mt-12 max-w-[1296px] sm:mt-14">
        <div
          data-reveal="left"
          style={{ "--d": "250ms", "--drift": "46px" } as CSSProperties}
          className="landing-drift landing-card absolute left-0 top-[90px] hidden h-[380px] w-[290px] -rotate-[7deg] overflow-hidden border-[6px] border-bg-white-0 shadow-[0_24px_48px_-16px_rgba(0,0,0,0.4)] xl:block"
        >
          <Photo src="/landing/student.jpg" alt="A student reading a textbook in a library" reveal={false} />
          <span className="absolute left-4 top-4 rounded-full bg-bg-white-0 px-3 py-1.5 text-caption font-semibold text-text-strong-950">Research methods</span>
        </div>
        <div
          data-reveal="right"
          style={{ "--d": "250ms", "--drift": "28px" } as CSSProperties}
          className="landing-drift landing-card absolute right-0 top-[56px] hidden h-[380px] w-[290px] rotate-[7deg] overflow-hidden border-[6px] border-bg-white-0 shadow-[0_24px_48px_-16px_rgba(0,0,0,0.4)] xl:block"
        >
          <Photo src="/landing/professional.jpg" alt="A woman reading a printed report at her desk" reveal={false} />
          <span className="absolute right-4 top-4 rounded-full bg-bg-white-0 px-3 py-1.5 text-caption font-semibold text-text-strong-950">Q3 market report.pdf</span>
        </div>
        <div
          data-reveal="rise"
          className="relative mx-auto max-w-[920px] rounded-[28px] bg-surface-inverse p-2 shadow-[0_40px_80px_-24px_rgba(0,0,0,0.5)] ring-1 ring-surface-inverse-text/25 sm:rounded-[36px] sm:p-[11px]"
        >
          <div className="overflow-hidden rounded-[20px] sm:rounded-[26px] md:h-[560px]">
            <LandingAppMock />
          </div>
        </div>
      </div>
    </section>
  );
}

function SectionHead({ title, children, id }: { title: string; children?: ReactNode; id?: string }) {
  return (
    <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between lg:gap-10">
      <h2 id={id} data-reveal="head" className="landing-title max-w-[720px] text-cal-4xl text-text-strong-950 sm:text-cal-5xl">
        {title}
      </h2>
      {children ? <p className="max-w-[420px] text-body text-text-sub-600 sm:text-onest-regular-md">{children}</p> : null}
    </div>
  );
}

const section = "landing-section bg-bg-white-0 px-5 py-14 sm:px-10 sm:py-20 lg:px-16";

function AudienceCard({ photo, alt, title, body, children, delay }: { photo: string; alt: string; title: string; body: string; children: ReactNode; delay: number }) {
  return (
    <div className="flex flex-col gap-5">
      <div className="landing-card relative aspect-[4/5] overflow-hidden bg-bg-weak-50" style={d(delay)}>
        <Photo src={photo} alt={alt} />
        <div className="absolute inset-x-4 bottom-4">{children}</div>
      </div>
      <div className="flex flex-col gap-1.5 px-2">
        <h3 className="text-onest-semibold-lg text-text-strong-950">{title}</h3>
        <p className="text-body text-text-sub-600">{body}</p>
      </div>
    </div>
  );
}

export function LandingAudience() {
  return (
    <section className={`${section} flex flex-col gap-10 sm:gap-14`}>
      <SectionHead title="For anything you have to read and need to keep">
        Students use it for lectures. Professionals use it for reports, contracts and training. The tools are the same.
      </SectionHead>
      <div className="grid grid-cols-1 gap-8 md:grid-cols-3 md:gap-6">
        <AudienceCard
          photo="/landing/lecture.jpg"
          alt="A lecturer teaching a class in a lecture hall"
          title="Courses and lectures"
          body="Record the session and get a transcript, a summary and a quiz from it."
          delay={0}
        >
          <LandingGlass className="flex flex-col gap-2">
            <div className="flex items-center gap-2">
              <span className="landing-pulse size-2.5 rounded-full bg-state-error-base" />
              <span className="min-w-0 flex-1 truncate text-ui-label font-semibold text-text-strong-950">Live Recording, week 3</span>
              <LandingTimer from={768} className="text-small text-text-sub-600" />
            </div>
            <LandingWave />
            <span className="rounded-10 bg-bg-weak-50 px-3 py-2 text-small font-medium text-state-success-text">We can hear you clearly</span>
          </LandingGlass>
        </AudienceCard>
        <AudienceCard
          photo="/landing/contract.jpg"
          alt="A man leafing through a bound contract"
          title="Reports, contracts and policies"
          body="Get the main points of a long document, each one tied to its page."
          delay={80}
        >
          <LandingGlass className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-3">
              <span className="text-ui-label font-semibold text-text-strong-950">Q3 market report</span>
              <span className="text-small text-text-sub-600">64 pages</span>
            </div>
            {[
              ["Revenue grew 12% on last year, led by the enterprise tier.", "Page 8"],
              ["Churn rose among small accounts after the price change.", "Page 21"],
            ].map(([text, page]) => (
              <div key={page} className="flex flex-col items-start gap-1.5 border-t border-stroke-soft-200 pt-3">
                <span className="text-small text-text-strong-950">{text}</span>
                <LandingPageChip>{page}</LandingPageChip>
              </div>
            ))}
          </LandingGlass>
        </AudienceCard>
        <AudienceCard
          photo="/landing/bus.jpg"
          alt="A man on a bus smiling at his phone"
          title="Exams and certifications"
          body="Flashcards bring back the ones you missed, so the weak spots get the time."
          delay={160}
        >
          <LandingGlass className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="text-small font-semibold text-orange-600">Answer</span>
              <span className="text-small text-text-sub-600">3 of 6 due</span>
            </div>
            <span className="landing-title text-cal-xl text-text-strong-950">What would have happened anyway.</span>
            <div className="flex flex-wrap gap-1.5">
              {["1 min", "10 min", "1 day", "2 days"].map((r, i) => (
                <span
                  key={r}
                  className={`rounded-full px-3 py-1.5 text-caption font-medium ${
                    i === 2 ? "bg-bg-strong-950 text-text-white-0" : "border border-stroke-sub-300 text-text-strong-950"
                  }`}
                >
                  {r}
                </span>
              ))}
            </div>
          </LandingGlass>
        </AudienceCard>
      </div>
    </section>
  );
}

function Tile({ title, body, children, className = "" }: { title: string; body: string; children: ReactNode; className?: string }) {
  return (
    <article data-reveal="rise" className={`landing-card flex min-w-0 flex-col gap-5 bg-bg-weak-50 p-5 sm:p-8 ${className}`}>
      <div className="flex flex-col gap-2">
        <h3 className="landing-title text-cal-2xl text-text-strong-950">{title}</h3>
        <p className="max-w-[460px] text-body text-text-sub-600">{body}</p>
      </div>
      {children}
    </article>
  );
}

const MORE: { title: string; body: string }[] = [
  { title: "Chapters for audio and video", body: "Long recordings are split into chapters with timestamps, so you can jump to the part you need." },
  { title: "Read aloud", body: "Have a document read to you, from the top or from the sentence you select. The text highlights as it is read." },
  { title: "Search inside a source", body: "Find a word or a phrase anywhere in the document." },
  { title: "Your library", body: "Every source you have added, with the summary, quiz and deck you made from it." },
];

export function LandingTools() {
  return (
    <section id="features" className={`${section} flex scroll-mt-24 flex-col gap-10 sm:gap-14 lg:px-12`}>
      <div className="mx-auto flex max-w-[820px] flex-col items-center gap-5 text-center">
        <h2 data-reveal="head" className="landing-title text-cal-4xl text-text-strong-950 sm:text-cal-5xl lg:text-cal-7xl">Try a question and a card</h2>
        <p className="text-body text-text-sub-600 sm:text-onest-regular-md">Both come from the sample document used in the walkthrough.</p>
      </div>

      <div className="flex flex-col gap-4">
        <div className="landing-stagger grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Tile title="A summary you can check" body="Every point links to the page it came from, so you can open the original and check.">
            <div className="landing-card flex flex-1 flex-col gap-4 bg-bg-white-0 p-5 sm:p-6">
              <span className="text-onest-semibold-sm text-text-strong-950">Measuring Social Impact: A Practical Guide</span>
              <LandingSummaryPoints />
            </div>
          </Tile>
          <Tile title="A quiz written from your source" body="Choose how many questions. Each answer comes with the page behind it.">
            <LandingQuizDemo />
          </Tile>
        </div>
        <div className="landing-stagger grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,497fr)_minmax(0,779fr)]">
          <Tile title="Flashcards that come back when they're due" body="Tell Grasp how each card went. The ones you missed come back sooner.">
            <LandingFlashcardDemo />
          </Tile>
          <Tile
            title="Record a lecture or a meeting"
            body="The audio is saved in full before transcription starts, so a failed transcript never costs you the recording."
          >
            <div className="landing-card flex flex-1 flex-col justify-center gap-4 bg-bg-white-0 p-5 sm:p-6">
              <div className="flex items-center gap-2.5">
                <span className="landing-pulse size-2.5 rounded-full bg-state-error-base" />
                <span className="min-w-0 flex-1 truncate text-onest-semibold-sm text-text-strong-950">Quarterly planning meeting</span>
                <LandingTimer from={768} className="text-ui-label text-text-sub-600" />
              </div>
              <LandingWave className="h-16" />
              <span className="rounded-12 bg-bg-weak-50 px-4 py-2.5 text-small font-medium text-state-success-text">We can hear you clearly</span>
            </div>
          </Tile>
        </div>
      </div>

      <div className="flex flex-col gap-6 sm:gap-8">
        <h3 data-reveal="head" className="landing-title text-cal-3xl text-text-strong-950">Also in Grasp</h3>
        <div className="landing-stagger grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 lg:gap-6">
          {MORE.map((item) => (
            <div key={item.title} data-reveal="rise" className="landing-card flex flex-col gap-2.5 bg-bg-weak-50 px-6 pb-7 pt-6 sm:px-7 sm:pb-8 sm:pt-7">
              <h4 className="landing-title text-cal-xl text-text-strong-950">{item.title}</h4>
              <p className="text-body text-text-sub-600">{item.body}</p>
            </div>
          ))}
        </div>
      </div>

      <Link href="/register" className={`${primary} min-h-14 w-full self-center px-7 text-onest-semibold-sm sm:w-auto`}>
        Get started
      </Link>
    </section>
  );
}

/** "How it works": the walkthrough and its chapters, on the dark ground the showcase uses. It replaced the three written steps (v4). */
export function LandingHow() {
  return (
    <section id="how" className="landing-section flex scroll-mt-24 flex-col gap-10 bg-surface-inverse px-5 py-14 text-surface-inverse-text sm:gap-14 sm:px-10 sm:py-24 lg:px-16">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between lg:gap-10">
        <h2 data-reveal="head" className="landing-title text-cal-4xl sm:text-cal-5xl lg:text-[56px] lg:leading-[60px]">How it works</h2>
        <p className="max-w-[440px] text-body text-surface-inverse-text/60 sm:text-onest-regular-md">
          A 90-second walkthrough on a six-page sample PDF, one feature at a time. It has captions and no sound.
        </p>
      </div>
      <LandingWalkthrough still={<LandingAppMock />} />
    </section>
  );
}

export function LandingPhones() {
  return (
    <section id="phone" className={`${section} flex scroll-mt-24 flex-col items-center gap-10 sm:gap-14`}>
      <div className="flex max-w-[640px] flex-col items-center gap-4 text-center">
        <h2 data-reveal="head" className="landing-title text-cal-4xl text-text-strong-950 sm:text-cal-5xl">It&apos;s on your phone too</h2>
        <p className="text-body text-text-sub-600 sm:text-onest-regular-md">
          Grasp runs in your phone&apos;s browser. The summary opens as a sheet over the document, and tapping a page number takes
          you to that page.
        </p>
      </div>
      <div className="landing-card -mx-5 flex w-[calc(100%+2.5rem)] gap-6 overflow-x-auto bg-bg-weak-50 px-6 pb-10 pt-12 sm:mx-0 sm:w-full sm:justify-center sm:gap-10 lg:gap-16 lg:pt-20">
        {[
          { phone: <LandingPhoneHome />, title: "Start on your phone", line: "Upload, paste a link or record.", lift: false },
          { phone: <LandingPhoneSummary />, title: "Read the summary", line: "It sits over the document.", lift: true },
          { phone: <LandingPhonePage />, title: "Check the page", line: "Tap a page number to jump there.", lift: false },
        ].map((item, i) => (
          <div key={item.title} data-reveal="rise" style={d(i * 120)} className={`flex shrink-0 flex-col items-center gap-5 ${item.lift ? "lg:-mt-10" : ""}`}>
            {item.phone}
            <div className="flex flex-col items-center gap-1 text-center">
              <h3 className="text-onest-semibold-md text-text-strong-950">{item.title}</h3>
              <p className="text-small text-text-sub-600">{item.line}</p>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

const TRUST = [
  { title: "Saved first", body: "Uploads and recordings go to your library before anything else happens. A recording's audio is saved in full before it is transcribed." },
  { title: "Try again without re-uploading", body: "If a step fails, your source is still there." },
  { title: "Keeps going if you close the tab", body: "Summaries, quizzes and flashcards keep writing after you leave the page." },
];

export function LandingTrust() {
  return (
    <section className="landing-section flex flex-col gap-10 bg-surface-inverse px-5 py-14 text-surface-inverse-text sm:gap-14 sm:px-10 sm:py-24 lg:px-16">
      <h2 data-reveal="head" className="landing-title text-cal-4xl sm:text-cal-5xl lg:text-[56px] lg:leading-[60px]">Nothing you upload gets lost</h2>
      <ol className="landing-stagger grid grid-cols-1 gap-8 md:grid-cols-3">
        {TRUST.map((item, i) => (
          <li key={item.title} data-reveal="rise" className="flex flex-col gap-3 border-t border-surface-inverse-text/25 pr-4 pt-6 md:pr-8">
            <span className="text-ui-label font-semibold text-orange-500" aria-hidden="true">
              {String(i + 1).padStart(2, "0")}
            </span>
            <h3 className="landing-title text-cal-xl sm:text-[26px] sm:leading-[30px]">{item.title}</h3>
            <p className="text-body text-surface-inverse-text/60">{item.body}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

export function LandingFaq() {
  return (
    <section id="faq" className={`${section} grid scroll-mt-24 grid-cols-1 gap-8 lg:grid-cols-[420px_1fr] lg:gap-16`}>
      <div className="flex flex-col gap-4">
        <h2 data-reveal="head" className="landing-title text-cal-4xl text-text-strong-950 sm:text-cal-5xl">Common questions</h2>
        <p className="text-body text-text-sub-600 sm:text-onest-regular-md">Short answers about sources, accuracy and flashcards.</p>
      </div>
      <div className="landing-stagger flex flex-col">
        <LandingFaqItem question="What can I add?" defaultOpen>
          PDF, DOCX or TXT files up to 20MB, and audio or video files. You can also paste text, paste a link to a web page, or
          record live in your browser.
        </LandingFaqItem>
        <LandingFaqItem question="Can I trust the summary?">
          Every point links to the page it came from, so you can check it against the original.
        </LandingFaqItem>
        <LandingFaqItem question="How do the flashcards decide what comes back?">
          You choose when each card returns: in a minute, ten minutes, a day or two days.
        </LandingFaqItem>
        <LandingFaqItem question="Can I paste a link to a video?">
          A link is read as a web page, so an article works. A video page usually has too little text to read. To study a video,
          upload the file.
        </LandingFaqItem>
        <LandingFaqItem question="Is there an app?">
          No app to install. Grasp runs in the browser on your phone and your computer.
        </LandingFaqItem>
      </div>
    </section>
  );
}

export function LandingClosing() {
  return (
    <section className="landing-section grid grid-cols-1 items-center gap-8 bg-bg-white-0 p-4 lg:grid-cols-2 lg:gap-0">
      <div className="flex flex-col gap-6 px-2 pt-8 sm:px-8 lg:px-12 lg:py-10">
        <h2 data-reveal="head" className="landing-title text-cal-4xl text-text-strong-950 sm:text-cal-5xl lg:text-cal-7xl">What do you need to know by Friday?</h2>
        <p className="max-w-[440px] text-body text-text-sub-600 sm:text-onest-regular-md">
          Add a source and have something to work from today.
        </p>
        <div className="flex flex-col items-start gap-4">
          <Link href="/register" className={`${primary} min-h-14 w-full px-8 text-onest-semibold-sm sm:w-auto`}>
            Get started
          </Link>
          <p className="text-small text-text-sub-600">PDF, DOCX or TXT, up to 20MB.</p>
        </div>
      </div>
      <div className="landing-card relative aspect-[5/4] overflow-hidden bg-bg-weak-50 lg:aspect-auto lg:h-[520px]">
        <Photo src="/landing/closing.jpg" alt="A woman smiling as she reads a textbook at a sunlit table" />
        <LandingGlass className="absolute bottom-4 left-4 right-4 flex items-center gap-3 sm:right-auto">
          <span className="grid size-11 shrink-0 place-items-center rounded-12 bg-bg-weak-50">
            <Icon name="file-02" className="size-5 text-orange-500" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-ui-label font-semibold text-text-strong-950">Reading for Friday.pdf</span>
            <span className="block text-small text-text-sub-600">64 pages, in your library</span>
          </span>
          <span className="shrink-0 rounded-full bg-bg-weak-50 px-3 py-1.5 text-caption font-semibold text-state-success-text">Summary ready</span>
        </LandingGlass>
      </div>
    </section>
  );
}

export function LandingFooter() {
  return (
    <footer className="landing-section flex flex-col gap-5 bg-bg-white-0 px-6 py-6 sm:flex-row sm:items-center sm:justify-between sm:px-10">
      <span className="flex items-center gap-2">
        <Logo className="size-8" />
        <span className="landing-title text-cal-xl text-text-strong-950">Grasp</span>
      </span>
      <nav aria-label="Footer" className="flex flex-wrap gap-x-6 gap-y-2">
        {NAV.map((item) => (
          <a key={item.href} href={item.href} className="text-ui-label text-text-sub-600 hover:text-text-strong-950">
            {item.label}
          </a>
        ))}
        <Link href="/login" className="text-ui-label text-text-sub-600 hover:text-text-strong-950">
          Sign in
        </Link>
      </nav>
      <span className="text-small text-text-sub-600">© 2026 Grasp</span>
    </footer>
  );
}
