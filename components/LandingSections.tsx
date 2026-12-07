import type { CSSProperties, ReactNode } from "react";
import Link from "next/link";
import { Icon, type IconName } from "./Icon";
import { Logo } from "./Logo";
import { LandingFaqItem, LandingFlashcardDemo, LandingQuizDemo, LandingTimer } from "./LandingDemos";
import {
  LandingAppMock,
  LandingGlass,
  LandingHandScreen,
  LandingPageChip,
  LandingPhoneHome,
  LandingPhonePage,
  LandingPhoneSummary,
  LandingSummaryPoints,
  LandingWave,
} from "./LandingMocks";

/**
 * The landing page's sections, top to bottom, from the Figma frame "Grasp — One-page landing v2" (6421:3839).
 *
 * WHERE THE BUILD DEPARTS FROM THE FRAME, each because of a rule this repo already has:
 * - "Get started" is fill/primary with DARK ink (text/on-primary). The frame draws white on orange, which is 3.16:1.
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
  "inline-flex items-center justify-center rounded-full bg-fill-primary font-semibold text-text-on-primary transition-colors hover:bg-hover-primary active:translate-y-px";
const secondary =
  "inline-flex items-center justify-center rounded-full bg-bg-weak-50 font-semibold text-text-strong-950 transition-colors hover:bg-hover-weak active:translate-y-px";

const NAV = [
  { href: "#features", label: "Features" },
  { href: "#how", label: "How it works" },
  { href: "#phone", label: "On your phone" },
  { href: "#faq", label: "FAQ" },
];

export function LandingNav() {
  return (
    <header className="landing-nav sticky top-3 z-40 mx-auto w-full max-w-[1120px] px-1 sm:top-5">
      <div className="flex items-center justify-between gap-3 rounded-full border border-stroke-soft-200 bg-bg-white-0/90 py-2 pl-4 pr-2 shadow-[0_8px_24px_-8px_rgba(0,0,0,0.18)] backdrop-blur">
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
        <div className="flex items-center gap-1.5">
          <Link href="/login" className="hidden rounded-full px-4 py-2.5 text-ui-label text-text-strong-950 transition-colors hover:bg-hover-weak sm:block">
            Sign in
          </Link>
          <Link href="/register" className={`${primary} min-h-11 px-5 text-ui-label`}>
            Get started
          </Link>
        </div>
      </div>
    </header>
  );
}

const FAN: { kind: string; lines: string; title: string; meta: string; x: number; y: number; r: number }[] = [
  { kind: "PDF", lines: "Revenue grew 12% on last year, led by enterprise.", title: "Q3 market report", meta: "64 pages", x: -534, y: 72, r: -16 },
  { kind: "AUDIO", lines: "Launch moves to the 14th. Dana owns the checklist.", title: "Monday team meeting", meta: "32:10", x: -356, y: 30, r: -10 },
  { kind: "VIDEO", lines: "Chapter 2: handling a customer complaint.", title: "Onboarding training", meta: "18:40", x: -178, y: 6, r: -4 },
  { kind: "LINK", lines: "Start with what went well before what went wrong.", title: "How to run a retrospective", meta: "Web page", x: 0, y: 0, r: 0 },
  { kind: "DOCX", lines: "Payment is due within 30 days of invoice.", title: "Supplier contract", meta: "28 pages", x: 178, y: 6, r: 4 },
  { kind: "REC", lines: "An outcome is what changes for people.", title: "Impact measurement, week 3", meta: "Recorded live", x: 356, y: 30, r: 10 },
  { kind: "TXT", lines: "Three of five users missed the export button.", title: "User interview notes", meta: "Pasted text", x: 534, y: 72, r: 16 },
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

      <div className="landing-fan relative mt-10 h-[230px] sm:mt-14 sm:h-[300px] lg:h-[330px]" aria-hidden="true">
        {FAN.map((card, i) => (
          <div
            key={card.kind}
            className="landing-fan-card absolute left-1/2 top-0 -ml-[75px] w-[150px] sm:-ml-[95px] sm:w-[190px] lg:-ml-[106px] lg:w-[212px]"
            style={{ "--x": `${card.x}px`, "--y": `${card.y}px`, "--r": `${card.r}deg`, "--d": `${520 + Math.abs(i - 3) * 70}ms`, "--i": i } as CSSProperties}
          >
            <div className="landing-card flex flex-col gap-3 border border-stroke-soft-200 bg-bg-white-0 p-3 text-left shadow-[0_24px_48px_-16px_rgba(0,0,0,0.18)] sm:p-4">
              <span className="self-start rounded-6 bg-bg-weak-50 px-2 py-0.5 text-[11px] font-bold leading-4 tracking-wider text-text-sub-600">
                {card.kind}
              </span>
              <span className="min-h-[72px] rounded-12 bg-bg-weak-50 p-3 text-caption text-text-sub-600 sm:min-h-[92px]">{card.lines}</span>
              <span className="text-ui-label font-semibold text-text-strong-950">{card.title}</span>
              <span className="text-caption text-text-sub-600">{card.meta}</span>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

export function LandingShowcase() {
  return (
    <section className="landing-section overflow-hidden bg-surface-inverse px-4 py-16 text-surface-inverse-text sm:px-12 sm:py-24">
      <div className="mx-auto flex max-w-[760px] flex-col items-center gap-5 text-center">
        <h2 data-reveal="head" className="landing-title text-cal-4xl sm:text-cal-5xl lg:text-cal-7xl">Grasp works beside the source you&apos;re reading</h2>
        <p className="max-w-[560px] text-body text-surface-inverse-text/75 sm:text-onest-regular-md">
          Ask for a summary, a quiz or flashcards from the panel next to your document. Grasp keeps writing while you read.
        </p>
      </div>
      <div className="relative mx-auto mt-12 max-w-[1296px] sm:mt-14">
        <div
          data-reveal="left"
          style={{ "--d": "250ms", "--drift": "46px" } as CSSProperties}
          className="landing-drift landing-card absolute left-0 top-[90px] hidden h-[380px] w-[290px] -rotate-[7deg] overflow-hidden border-[6px] border-bg-white-0 shadow-[0_24px_48px_-16px_rgba(0,0,0,0.4)] xl:block"
        >
          <Photo src="/landing/student.jpg" alt="A student reading a textbook in a library" reveal={false} />
          <span className="absolute left-4 top-4 rounded-full bg-bg-white-0 px-3 py-1.5 text-caption font-semibold text-text-strong-950">Research methods, week 4</span>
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
              <span className="min-w-0 flex-1 truncate text-ui-label font-semibold text-text-strong-950">Impact measurement, week 3</span>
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

const MORE: { icon: IconName; title: string; body: string }[] = [
  { icon: "volume-high", title: "Read aloud", body: "Have a document read to you, from the top or from the sentence you select. The text highlights as it is read." },
  { icon: "search-01", title: "Search inside a source", body: "Find a word or a phrase anywhere in the document." },
  { icon: "archive", title: "Your library", body: "Every source you have added, with the summary, quiz and deck you made from it." },
  { icon: "link-05", title: "Paste text or a link", body: "No file? Paste the text, or a link to an article, and Grasp reads it." },
];

export function LandingTools() {
  return (
    <section id="features" className={`${section} flex scroll-mt-24 flex-col gap-10 sm:gap-14`}>
      <SectionHead title="Four ways to work through a source">Two of them you can try here: pick an answer, turn the card.</SectionHead>
      <div className="landing-stagger grid grid-cols-1 gap-4 lg:grid-cols-12">
        <Tile
          className="lg:col-span-7"
          title="A summary you can check"
          body="Every point links to the page it came from, so you can open the original and check."
        >
          <div className="landing-card flex flex-1 flex-col gap-4 bg-bg-white-0 p-5">
            <span className="text-onest-semibold-sm text-text-strong-950">Measuring Social Impact: A Practical Guide</span>
            <LandingSummaryPoints />
          </div>
        </Tile>
        <Tile className="lg:col-span-5" title="A quiz written from your source" body="Choose how many questions. Each answer comes with the page behind it.">
          <LandingQuizDemo />
        </Tile>
        <Tile
          className="lg:col-span-5"
          title="Flashcards that come back when they're due"
          body="Tell Grasp how each card went. The ones you missed come back sooner."
        >
          <LandingFlashcardDemo />
        </Tile>
        <Tile
          className="lg:col-span-7"
          title="Record a lecture or a meeting"
          body="The audio is saved in full before transcription starts, so a failed transcript never costs you the recording."
        >
          <div className="landing-card flex flex-1 flex-col justify-center gap-4 bg-bg-white-0 p-5">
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

      <div className="grid grid-cols-1 items-center gap-8 pt-6 lg:grid-cols-2 lg:gap-16">
        <div className="flex flex-col gap-5">
          <h3 data-reveal="head" className="landing-title text-cal-3xl text-text-strong-950 sm:text-cal-5xl">Chapters for long video and audio</h3>
          <p className="text-body text-text-sub-600 sm:text-onest-regular-md">
            Upload an audio or video file. Grasp divides it into chapters with a full transcript, and the same summary, quiz and
            flashcards work on top.
          </p>
          <ul className="flex flex-col gap-2.5">
            {["Chapters with timestamps", "Pick a part to generate from", "The same tools as documents"].map((b) => (
              <li key={b} className="flex items-center gap-3 text-onest-medium-sm text-text-strong-950">
                <span className="size-2 rounded-full bg-orange-500" /> {b}
              </li>
            ))}
          </ul>
        </div>
        <div data-reveal="rise" className="landing-card flex flex-col gap-4 bg-bg-weak-50 p-4 sm:p-5">
          <div className="landing-card relative aspect-video overflow-hidden">
            <Photo src="/landing/lecturer.jpg" alt="A lecturer explaining something to the camera" reveal={false} />
            <span className="absolute bottom-3 left-3 grid size-11 place-items-center rounded-full bg-bg-white-0 text-text-strong-950">
              <Icon name="play" className="size-5" />
            </span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-bg-white-0" aria-hidden="true">
            <i className="landing-scrub block h-full rounded-full bg-orange-500" />
          </div>
          <div className="flex self-start rounded-12 bg-bg-white-0 p-1">
            <span className="rounded-10 bg-bg-weak-50 px-3.5 py-1.5 text-ui-label text-text-strong-950">Chapters</span>
            <span className="px-3.5 py-1.5 text-ui-label text-text-sub-600">Transcripts</span>
          </div>
          {[
            ["0:00", "Why proof matters", "What a funder wants to see before they believe a claim."],
            ["6:40", "Outputs and outcomes", "The difference between what was done and what changed."],
            ["14:00", "The counterfactual", "What would have happened without you."],
          ].map(([time, title, line], i) => (
            <div key={time} style={{ "--i": i } as CSSProperties} className="landing-chapter flex flex-col items-start gap-1 rounded-12 px-3 py-2">
              <span className="rounded-6 bg-bg-white-0 px-2 py-0.5 text-caption font-medium text-text-sub-600">{time}</span>
              <span className="text-onest-semibold-sm text-text-strong-950">{title}</span>
              <span className="text-small text-text-sub-600">{line}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-6 pt-6">
        <h3 className="landing-title text-cal-3xl text-text-strong-950">Also in Grasp</h3>
        <div className="grid grid-cols-1 gap-x-8 gap-y-8 sm:grid-cols-2 lg:grid-cols-4">
          {MORE.map((item, i) => (
            <div key={item.title} className="flex flex-col gap-3">
              <span data-reveal="line" style={d(i * 70)} className="block h-px bg-stroke-sub-300" />
              <div data-reveal="write" style={d(i * 70 + 150)} className="flex flex-col gap-3">
                <Icon name={item.icon} className="mt-2 size-6 text-orange-500" />
                <h4 className="text-onest-semibold-md text-text-strong-950">{item.title}</h4>
                <p className="text-body text-text-sub-600">{item.body}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

const STEPS = [
  { title: "Add a source", body: "Upload a PDF, add a recording or paste a link. Grasp saves it to your library before it does anything else." },
  { title: "Pick a tool", body: "Choose a summary, a quiz or flashcards. It keeps writing if you close the tab." },
  { title: "Come back to it", body: "Open the deck when cards are due. The ones you missed come first." },
];

export function LandingSteps() {
  return (
    <section id="how" className={`${section} grid scroll-mt-24 grid-cols-1 gap-10 lg:grid-cols-[420px_1fr] lg:gap-16`}>
      <div className="flex flex-col gap-6">
        <h2 data-reveal="head" className="landing-title text-cal-4xl text-text-strong-950 sm:text-cal-5xl">How it works</h2>
        <p className="text-body text-text-sub-600 sm:text-onest-regular-md">
          Most of the work happens once, when you add a source. After that it&apos;s a few minutes with your cards.
        </p>
        <div className="landing-card relative mt-2 aspect-square overflow-hidden bg-bg-weak-50">
          <Photo src="/landing/phone.jpg" alt="A hand holding a phone that shows a Grasp summary" />
          <div className="absolute left-[33.8%] top-[9.3%] h-[69.8%] w-[32.3%] overflow-hidden rounded-[7%/3.3%]">
            <LandingHandScreen />
          </div>
        </div>
      </div>
      <ol className="flex flex-col">
        {STEPS.map((step, i) => (
          <li key={step.title} className="flex flex-col">
            <span data-reveal="line" style={d(i * 90)} className="block h-px bg-stroke-sub-300" />
            <div data-reveal="write" style={d(i * 90 + 150)} className="flex gap-5 py-8 sm:gap-8 sm:py-10">
              <span className="landing-title text-cal-5xl text-orange-500 sm:text-cal-8xl" aria-hidden="true">
                {i + 1}
              </span>
              <div className="flex flex-col gap-2.5 pt-1 sm:pt-3">
                <h3 className="landing-title text-cal-2xl text-text-strong-950 sm:text-cal-4xl">{step.title}</h3>
                <p className="max-w-[520px] text-body text-text-sub-600 sm:text-onest-regular-md">{step.body}</p>
              </div>
            </div>
          </li>
        ))}
      </ol>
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
          { phone: <LandingPhoneHome />, title: "Add a source", line: "Upload, paste a link or record.", lift: false },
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
  { title: "Saved first", body: "Uploads and recordings go to your library before anything else happens." },
  { title: "Retry, don't restart", body: "If a step fails, your source is still there. Try again without uploading it twice." },
  { title: "Every answer has a page", body: "Summaries, questions and cards link back to the page they came from, so you can check them." },
];

export function LandingTrust() {
  return (
    <section className={`${section} flex flex-col gap-10`}>
      <h2 data-reveal="head" className="landing-title text-cal-4xl text-text-strong-950 sm:text-cal-5xl">Nothing you upload gets lost</h2>
      <div className="landing-stagger grid grid-cols-1 gap-4 md:grid-cols-3">
        {TRUST.map((item) => (
          <div key={item.title} data-reveal="rise" className="landing-card flex flex-col gap-2.5 bg-bg-weak-50 p-6 sm:p-7">
            <h3 className="landing-title text-cal-xl text-text-strong-950">{item.title}</h3>
            <p className="text-body text-text-sub-600">{item.body}</p>
          </div>
        ))}
      </div>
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
      <div className="landing-stagger flex flex-col gap-3">
        <LandingFaqItem question="What can I add?" defaultOpen>
          PDF, DOCX or TXT files up to 20MB, and audio or video files. You can also paste text, paste a link to a web page, or
          record live in your browser.
        </LandingFaqItem>
        <LandingFaqItem question="Is it only for students?">
          No. It works on any document, recording or article, so it suits coursework, certification prep, and long reports or
          contracts at work.
        </LandingFaqItem>
        <LandingFaqItem question="Can I trust the summary?">
          Every point links to the page it came from, so you can check it against the original.
        </LandingFaqItem>
        <LandingFaqItem question="How do the flashcards decide what comes back?">
          You choose when each card returns: in a minute, ten minutes, a day or two days. The ones you missed come back first.
        </LandingFaqItem>
        <LandingFaqItem question="Does it keep working if I close the tab?">
          Yes. Summaries, quizzes and flashcards keep writing after you leave the page.
        </LandingFaqItem>
        <LandingFaqItem question="Can I paste a link to a video?">
          A link is read as a web page, so an article works. A video page usually has too little text to read. To study a video,
          upload the file.
        </LandingFaqItem>
        <LandingFaqItem question="What if an upload fails?">
          If the connection drops, you can try again without choosing the file a second time. A source that has uploaded stays
          in your library even if a later step fails.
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
          Add a source and have a summary, a quiz or a deck to work from today.
        </p>
        <div className="flex flex-col items-start gap-4">
          <Link href="/register" className={`${primary} min-h-14 w-full px-8 text-onest-semibold-sm sm:w-auto`}>
            Get started
          </Link>
          <p className="text-small text-text-sub-600">PDF, DOCX or TXT, up to 20MB. Audio, video, a link or a recording work too.</p>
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
