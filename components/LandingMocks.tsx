import type { CSSProperties, ReactNode } from "react";
import { Icon } from "./Icon";
import { Logo } from "./Logo";

/**
 * Pictures of the product for the landing page, drawn in markup and not as screenshots, so they follow the theme,
 * stay sharp, and show only what Grasp does today (no ask box, a sidebar of Home and Library). They are pictures:
 * nothing here is wired to anything. The content is the sample document's, "Measuring Social Impact".
 */

const BARS = [12, 22, 34, 18, 44, 28, 14, 38, 48, 26, 12, 36, 46, 22, 16, 32, 42, 20, 10, 28, 40, 18, 14, 30, 44, 24, 16, 36, 22, 12, 34, 46, 26, 16, 24, 38];

/** The recorder's level, as a row of bars. The first two thirds are orange, as if the recording had reached there. */
export function LandingWave({ className = "h-12" }: { className?: string }) {
  return (
    <div className={`landing-wave flex items-center justify-center gap-[3px] overflow-hidden ${className}`} aria-hidden="true">
      {BARS.map((h, i) => (
        <i key={i} style={{ "--h": `${h}px`, "--i": i } as CSSProperties} />
      ))}
    </div>
  );
}

/** A citation, as the product draws it under a paragraph: "Page 3". */
export function LandingPageChip({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex shrink-0 items-center rounded-6 border border-stroke-soft-200 bg-bg-white-0 px-2 py-0.5 text-caption font-medium text-text-strong-950">
      {children}
    </span>
  );
}

const POINTS = [
  { text: "An output is what you produce. An outcome is what changes for the people you produced it for.", page: "Page 1" },
  { text: "Impact is the share of that change you can reasonably claim.", page: "Page 2" },
  { text: "A modest claim with a method behind it survives due diligence.", page: "Page 4" },
];

/** Three summary points, each with the page it came from. */
export function LandingSummaryPoints({ count = 3 }: { count?: number }) {
  return (
    <ul className="flex flex-col gap-3">
      {POINTS.slice(0, count).map((p, i) => (
        <li key={p.page} data-reveal="write" style={{ "--d": `${500 + i * 260}ms` } as CSSProperties} className="flex flex-col items-start gap-1.5">
          <span className="text-small text-text-strong-950">{p.text}</span>
          <LandingPageChip>{p.page}</LandingPageChip>
        </li>
      ))}
    </ul>
  );
}

/** The card laid over a photograph: the product, on top of the moment it is used in. */
export function LandingGlass({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div
      data-reveal="glass"
      style={{ "--d": "200ms" } as CSSProperties}
      className={`rounded-18 bg-bg-white-0 p-4 shadow-[0_20px_40px_-12px_rgba(0,0,0,0.3)] ${className}`}
    >
      {children}
    </div>
  );
}

const RECENT = ["Measuring Social Impact: A Pra…", "Q3 market report", "Supplier contract", "Onboarding training", "User interview notes"];

/** The desktop app: the sidebar, the document, and the summary beside it. */
export function LandingAppMock() {
  return (
    <div className="grid h-full grid-cols-1 gap-2 bg-bg-soft-200 p-2 text-left md:grid-cols-[1fr_300px] lg:grid-cols-[190px_1fr_320px]">
      <aside className="hidden flex-col gap-1 rounded-14 bg-bg-white-0 p-3 lg:flex">
        <div className="mb-3 flex items-center gap-2">
          <Logo className="size-7" />
          <span className="text-onest-semibold-sm text-text-strong-950">Grasp</span>
        </div>
        <span className="flex items-center gap-2 rounded-10 bg-bg-active-50 px-3 py-2 text-ui-label text-text-strong-950">
          <Icon name="home" className="size-4 text-orange-500" /> Home
        </span>
        <span className="flex items-center gap-2 rounded-10 px-3 py-2 text-ui-label text-text-sub-600">
          <Icon name="archive" className="size-4" /> Library
        </span>
        <span className="mt-3 px-3 text-caption text-text-sub-600">Recent</span>
        {RECENT.map((r, i) => (
          <span
            key={r}
            className={`truncate rounded-10 px-3 py-1.5 text-small ${i === 0 ? "bg-bg-weak-50 text-text-strong-950" : "text-text-sub-600"}`}
          >
            {r}
          </span>
        ))}
        <div className="mt-auto flex items-center gap-2 rounded-12 bg-bg-weak-50 p-2">
          <span className="grid size-7 place-items-center rounded-full bg-bg-surface-800 text-caption font-semibold text-text-white-0">MC</span>
          <span className="text-caption font-medium text-text-strong-950">Maya Chen</span>
        </div>
      </aside>

      <div className="hidden min-w-0 flex-col overflow-hidden rounded-14 bg-bg-white-0 md:flex">
        <div className="flex items-center justify-between gap-3 border-b border-stroke-soft-200 px-4 py-2.5">
          <span className="truncate text-ui-label font-semibold text-text-strong-950">Measuring Social Impact: A Practical Guide</span>
          <span className="flex shrink-0 items-center gap-1.5 rounded-10 bg-fill-primary px-3 py-1.5 text-caption font-medium text-text-on-primary">
            <Icon name="add-circle" className="size-3.5" /> New source
          </span>
        </div>
        <div className="flex flex-1 flex-col gap-2.5 overflow-hidden px-6 py-5">
          <span className="text-cal-xl text-text-strong-950">Measuring Social Impact: A Practical Guide</span>
          <span className="text-caption text-text-sub-600">Page 1</span>
          <span className="text-onest-semibold-sm text-text-strong-950">Introduction</span>
          <p className="text-small text-text-sub-600">
            Impact measurement is how a venture proves that the change it claims to create is actually happening. It is not
            activity reporting: counting workshops delivered says nothing about whether anyone&apos;s situation improved.
          </p>
          <span className="mt-1 text-onest-semibold-sm text-text-strong-950">Outputs, outcomes and impact</span>
          <p className="text-small text-text-sub-600">
            An output is what you produce: 500 people trained. An outcome is what changes for them: 340 still using the skill
            six months later. Impact is the share of that change you can reasonably claim once you account for what would have
            happened anyway.
          </p>
          <p className="text-small text-text-sub-600">
            Confusing the three is the most common error in funding applications, and experienced funders read for it.
          </p>
        </div>
      </div>

      <div className="flex min-w-0 flex-col gap-3 overflow-hidden rounded-14 bg-bg-white-0 p-4">
        <span className="text-ui-label font-semibold text-text-strong-950">Summary · Document</span>
        <div className="flex flex-wrap gap-1.5">
          {(["quiz", "flashcards", "summary"] as const).map((tool) => (
            <span
              key={tool}
              className={`flex items-center gap-1.5 rounded-8 border px-2.5 py-1 text-caption font-medium capitalize ${
                tool === "summary" ? "border-orange-500 text-orange-600" : "border-stroke-soft-200 text-text-sub-600"
              }`}
            >
              <Icon name={tool} className="size-3.5" /> {tool}
            </span>
          ))}
        </div>
        <span className="text-onest-semibold-sm text-text-strong-950">Document overview</span>
        <p className="text-small text-text-sub-600">
          A practical guide to proving social impact: outputs versus outcomes, the counterfactual, and the evidence funders
          weigh.
        </p>
        <LandingPageChip>Page 1</LandingPageChip>
        <span className="mt-1 text-onest-semibold-sm text-text-strong-950">Outputs, outcomes and impact</span>
        <LandingSummaryPoints count={2} />
      </div>
    </div>
  );
}

function Phone({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div className={`w-[248px] shrink-0 rounded-[40px] bg-bg-surface-800 p-2 shadow-[0_32px_56px_-20px_rgba(0,0,0,0.3)] sm:w-[280px] ${className}`}>
      <div className="relative flex h-[520px] flex-col overflow-hidden rounded-[32px] bg-bg-weak-50 text-left sm:h-[580px]">{children}</div>
    </div>
  );
}

function PhoneBar({ title }: { title: string }) {
  return (
    <div className="flex items-center gap-2 bg-bg-white-0 px-3 py-3">
      <Icon name="arrow-left" className="size-4 text-text-strong-950" />
      <span className="min-w-0 flex-1 truncate text-caption font-semibold text-text-strong-950">{title}</span>
      <span className="flex shrink-0 items-center gap-1 rounded-10 bg-fill-primary px-2 py-1 text-[11px] font-medium leading-4 text-text-on-primary">
        <Icon name="add-circle" className="size-3" /> New source
      </span>
    </div>
  );
}

function PhonePills({ held }: { held?: "summary" }) {
  return (
    <div className="flex gap-1.5 bg-bg-white-0 px-3 pb-3">
      {(["quiz", "flashcards", "summary"] as const).map((tool) => (
        <span
          key={tool}
          className={`flex items-center gap-1 rounded-8 border px-2 py-1 text-[11px] font-medium capitalize leading-4 ${
            held === tool ? "border-orange-500 text-orange-600" : "border-stroke-soft-200 text-text-sub-600"
          }`}
        >
          <Icon name={tool} className="size-3" /> {tool}
        </span>
      ))}
    </div>
  );
}

function PhoneDocument() {
  return (
    <div className="flex flex-1 flex-col gap-2 px-4 py-4">
      <span className="text-caption text-text-sub-600">Page 1</span>
      <span className="text-onest-semibold-sm text-text-strong-950">Outputs, outcomes and impact</span>
      <p className="text-small text-text-sub-600">
        An output is what you produce: 500 people trained. An outcome is what changes for them: 340 still using the skill six
        months later.
      </p>
      <p className="text-small text-text-sub-600">
        Impact is the share of that change you can reasonably claim once you account for what would have happened anyway.
      </p>
    </div>
  );
}

const TILES = [
  { icon: "file-02", title: "Documents", formats: "PDF, DOCX, TXT" },
  { icon: "play-list", title: "Audio & video", formats: "MP3, MP4, MOV, WAV" },
  { icon: "mic-02", title: "Record", formats: "A class, a meeting, a call" },
] as const;

/** Home on a phone: the three ways in, the link row, and the Library. */
export function LandingPhoneHome() {
  return (
    <Phone>
      <div className="flex items-center justify-between bg-bg-white-0 px-4 py-3">
        <Icon name="menu-02" className="size-5 text-text-strong-950" />
        <span className="flex items-center gap-1.5">
          <Logo className="size-6" />
          <span className="text-ui-label font-semibold text-text-strong-950">Grasp</span>
        </span>
        <span className="grid size-6 place-items-center rounded-full bg-bg-surface-800 text-[10px] font-semibold leading-none text-text-white-0">MC</span>
      </div>
      <div className="flex flex-1 flex-col gap-3 px-3 py-4">
        <span className="landing-title text-center text-cal-xl text-text-strong-950">What do you want to learn?</span>
        <div className="grid grid-cols-3 gap-1.5">
          {TILES.map((t) => (
            <span key={t.title} className="flex flex-col gap-1.5 rounded-12 bg-bg-white-0 p-2">
              <Icon name={t.icon} className="size-4 text-orange-500" />
              <span className="text-[11px] font-semibold leading-4 text-text-strong-950">{t.title}</span>
              <span className="text-[10px] leading-[14px] text-text-sub-600">{t.formats}</span>
            </span>
          ))}
        </div>
        <span className="flex items-center gap-2 rounded-12 bg-bg-white-0 px-3 py-2.5 text-caption text-text-sub-600">
          <Icon name="link-05" className="size-4" /> Paste a link
        </span>
        <span className="mt-1 text-ui-label font-semibold text-text-strong-950">Library</span>
        {["Measuring Social Impact: A Practical Guide", "Q3 market report"].map((name) => (
          <span key={name} className="flex items-center gap-2.5 rounded-12 bg-bg-white-0 p-2.5">
            <span className="grid size-9 shrink-0 place-items-center rounded-10 bg-bg-weak-50">
              <Icon name="file-02" className="size-4 text-text-sub-600" />
            </span>
            <span className="min-w-0">
              <span className="block truncate text-caption font-medium text-text-strong-950">{name}</span>
              <span className="block text-[11px] leading-4 text-text-sub-600">PDF</span>
            </span>
          </span>
        ))}
      </div>
    </Phone>
  );
}

/** The summary on a phone: a sheet over the document. */
export function LandingPhoneSummary({ className = "" }: { className?: string }) {
  return (
    <Phone className={className}>
      <PhoneBar title="Measuring Social Impact: A Practical Guide" />
      <PhonePills held="summary" />
      <PhoneDocument />
      <div className="absolute inset-0 bg-bg-overlay" aria-hidden="true" />
      <div
        data-follow="sheet"
        className="absolute inset-x-0 bottom-0 top-[112px] flex flex-col rounded-t-18 bg-bg-white-0 shadow-[0_-8px_24px_rgba(0,0,0,0.12)]"
      >
        <span className="mx-auto mt-2 h-1 w-9 rounded-full bg-stroke-sub-300" />
        <div className="flex items-center justify-between border-b border-stroke-soft-200 px-4 py-3">
          <span className="landing-title text-cal-lg text-text-strong-950">Summary</span>
          <Icon name="chevron-down-small" className="size-5 text-text-strong-950" />
        </div>
        <div className="flex flex-col gap-3 px-4 py-4">
          <span className="text-onest-semibold-sm text-text-strong-950">Document overview</span>
          <p className="text-small text-text-sub-600">
            A practical guide to proving social impact: outputs versus outcomes, the counterfactual, and the evidence funders
            weigh.
          </p>
          <LandingPageChip>Page 1</LandingPageChip>
          <span className="text-onest-semibold-sm text-text-strong-950">Outputs, outcomes and impact</span>
          <LandingSummaryPoints count={2} />
        </div>
      </div>
    </Phone>
  );
}

/** A page chip tapped: the sheet steps down to a bar and the document is at that page. */
export function LandingPhonePage() {
  return (
    <Phone>
      <PhoneBar title="Measuring Social Impact: A Practical Guide" />
      <PhonePills held="summary" />
      <PhoneDocument />
      <div
        data-follow="sheet"
        className="flex items-center justify-between rounded-t-18 bg-bg-white-0 px-4 py-4 shadow-[0_-8px_24px_rgba(0,0,0,0.12)]"
      >
        <span className="text-ui-label font-semibold text-text-strong-950">Summary · Document</span>
        <span className="flex items-center gap-3 text-text-strong-950">
          <Icon name="chevron-down-small" className="size-5 rotate-180" />
          <Icon name="cancel-01" className="size-4" />
        </span>
      </div>
    </Phone>
  );
}

/**
 * A small phone screen laid on the photograph of a hand holding a phone. Its box is a size container, and every size inside is in
 * container units, so the screen scales with the photograph: 4.1cqw is 16px on a 390px phone.
 */
export function LandingHandScreen() {
  const heading = "mt-[6cqw] text-[length:4.3cqw] font-semibold leading-[1.3] text-text-strong-950";
  const body = "mt-[2cqw] text-[length:3.8cqw] leading-[1.45] text-text-sub-600";
  const chip =
    "mt-[2.5cqw] self-start rounded-[1.4cqw] border border-stroke-soft-200 px-[2.2cqw] py-[0.6cqw] text-[length:3.2cqw] font-medium leading-[1.4] text-text-strong-950";
  return (
    <div className="h-full overflow-hidden bg-bg-white-0 [container-type:inline-size]">
      <div className="landing-scroll flex flex-col p-[6cqw] text-left">
      <span className="text-[length:5.2cqw] font-semibold leading-[1.3] text-text-strong-950">Summary</span>
      <span className={heading}>Document overview</span>
      <span className={body}>A practical guide to proving social impact: outputs versus outcomes, and the evidence funders weigh.</span>
      <span className={chip}>Page 1</span>
      <span className={heading}>Outputs, outcomes and impact</span>
      <span className={body}>An output is what you produce. An outcome is what changes for the people you produced it for.</span>
      <span className={chip}>Page 1</span>
      <span className={heading}>The counterfactual</span>
      <span className={body}>Impact is the share of the change you can claim once you allow for what would have happened anyway.</span>
      <span className={chip}>Page 2</span>
      <span className={heading}>Reporting honestly</span>
      <span className={body}>State the counterfactual and how confident you are in it. A modest claim with a method behind it carries more weight.</span>
      <span className={chip}>Page 4</span>
      <span className={heading}>A checklist before you report</span>
      <span className={body}>Say what you produced, what changed, and how much of that change you can claim.</span>
      <span className={chip}>Page 6</span>
      </div>
    </div>
  );
}
