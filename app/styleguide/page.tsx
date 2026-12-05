import { Button } from "@/components/Button";
import { Card } from "@/components/Card";
import { Chip } from "@/components/Chip";
import { DeleteSourceDialogPreview } from "@/components/DeleteSourceDialogPreview";
import { DocumentText } from "@/components/DocumentText";
import { DocumentUpload } from "@/components/DocumentUpload";
import { UploadShell } from "@/components/UploadShell";
import { LinkBoxView } from "@/components/LinkBox";
import { EmptyState } from "@/components/EmptyState";
import { Icon } from "@/components/Icon";
import { Input } from "@/components/Input";
import { MobileNav } from "@/components/MobileNav";
import { Notice } from "@/components/Notice";
import { summaryStalled } from "@/lib/summary-copy";
import { PageChip } from "@/components/PageChip";
import { ProcessingState } from "@/components/ProcessingState";
import { ActivityPills, type Activity } from "@/components/ActivityPills";
import { WelcomePanel } from "@/components/WelcomePanel";
import { FlashcardDeckHome } from "@/components/FlashcardDeckHome";
import { FlashcardWaiting } from "@/components/FlashcardWaiting";
import { FlashcardReview } from "@/components/FlashcardReview";
import { FlashcardDone } from "@/components/FlashcardDone";
import { FlashcardAllCards } from "@/components/FlashcardAllCards";
import { FlashcardAllCardsLive } from "@/components/FlashcardAllCardsLive";
import { DECK_COPY } from "@/lib/flashcard-deck";
import { panelTitle, type PanelView } from "@/lib/panel-view";
import { QUIZ_ART, SUMMARY_ART, FLASHCARDS_ART } from "@/lib/start-art";
import { QUIZ_START_COPY } from "@/lib/quiz-setup";
import { Sidebar } from "@/components/Sidebar";
import { LibraryList } from "@/components/LibraryList";
import { SourceHistory } from "@/components/SourceHistory";
import { QuizSetupPreview } from "@/components/QuizSetupPreview";
import { GeneratingPanel } from "@/components/GeneratingPanel";
import { ConnectionLost } from "@/components/ConnectionLost";
import { UploadFailed } from "@/components/UploadFailed";
import { InlineError } from "@/components/InlineError";
import { tooLargeMessage } from "@/lib/upload-failure";
import { OfflinePill } from "@/components/ConnectionBanner";
import { GetStarted } from "@/components/GetStarted";
import { ToolHistoryCard } from "@/components/ToolHistoryCard";
import { FlashcardSetupPreview } from "@/components/FlashcardSetupPreview";
import { QUIZ_FAILED_COPY, QUIZ_GENERATING_COPY } from "@/lib/quiz-view";
import { FLASHCARDS_FAILED_COPY, FLASHCARDS_GENERATING_COPY } from "@/lib/flashcard-view";
import { FLASHCARD_SETUP_COPY } from "@/lib/flashcard-setup";
import { FailedPanel } from "@/components/FailedPanel";
import { QuizTaking } from "@/components/QuizTaking";
import { QuizAttemptInProgress } from "@/components/QuizAttemptInProgress";
import { QuizSaveFailed } from "@/components/QuizSaveFailed";
import { QUIZ_REPLACE_FAILED_COPY } from "@/lib/quiz-view";
import type { QuizTakeData } from "@/lib/quiz-take";
import type { TakeState } from "@/lib/quiz-take-state";
import { PartialNotice } from "@/components/SummaryPanel";
import { SourceBody } from "@/components/SourceBody";
import { PasteText } from "@/components/PasteText";
import { MediaReader } from "@/components/MediaReader";
import { LibraryRow } from "@/components/LibraryRow";
import { PdfLoadNotice, PdfSkeleton } from "@/components/PdfLoadNotice";
import { PDF_LOAD_COPY, partialBody, partialTitle } from "@/lib/pdf-load";
import { VideoChooser } from "@/components/VideoChooser";
import { MediaReaderRangePreview } from "@/components/MediaReaderRangePreview";
import { LateAudioPreview } from "@/components/LateAudioPreview";
import { LocalVideoPreview } from "@/components/LocalVideoPreview";
import { ResetFlowPreview } from "@/components/ResetFlowPreview";
import { RecorderPreview, RecordingHandoffPreview, RecordingScreensPreview } from "@/components/RecorderPreview";
import { noticeFor } from "@/lib/original-state";
import { SourceBox } from "@/components/SourceBox";
import { SourceCard } from "@/components/SourceCard";
import { ReaderToolbarPreview } from "@/components/ReaderToolbarPreview";
import { SelectionMenuPreview } from "@/components/SelectionMenuPreview";
import { SourceIndex } from "@/components/SourceIndex";
import { ThreePanelLayout } from "@/components/ThreePanelLayout";
import { Toast } from "@/components/Toast";

export const metadata = { title: "Grasp — style guide" };

/**
 * Enough pages for the reader's page readout to track — and page 3 puts its
 * heading *below* a paragraph on purpose. With every heading at the top of its
 * page, "scroll to the heading" and "scroll to the page" land in the same
 * place, and the index's whole behavioural fix is untestable.
 */
const GALLERY_PAGES = [
  "Introduction\n\nImpact measurement is how a venture proves that the change it claims to create is actually happening.",
  "Outputs, outcomes and impact\n\nAn output is what you produce — 500 people trained. An outcome is what changes for them — 340 still using the skill six months later. Impact is the part you can attribute to the work rather than to everything else happening in those people's lives.",
  "Funders read the method before they read the number, and a claim that cannot be traced back to one is treated as decoration however large it is. What follows is the part most reports leave out, and the part due diligence starts with.\n\nThe counterfactual\n\nThe hardest question a funder asks is what would have happened anyway. A programme that trains people who would have found work regardless has produced outputs and no impact, and the honest answer is often that you cannot fully separate the two.\n\nThe usual answers are a comparison group, a before-and-after with a plausible trend, or an honest account of why neither was available. All three are acceptable; pretending the question was not asked is not.\n\nState the counterfactual and how confident you are in it. A modest, well-evidenced claim survives due diligence; an ambitious one that cannot be traced back to a method does not, and the second kind is what makes funders distrust the first.\n\nNone of this requires a randomised trial. It requires saying which of the three you did, and not implying one of the others.",
];

const colourTokens = [
  ["text/strong-950", "bg-text-strong-950"],
  ["text/sub-600", "bg-text-sub-600"],
  ["text/soft-400", "bg-text-soft-400"],
  ["text/white-0", "bg-text-white-0"],
  ["bg/white-0", "bg-bg-white-0"],
  ["bg/weak-50", "bg-bg-weak-50"],
  ["bg/soft-200", "bg-bg-soft-200"],
  ["stroke/soft-200", "bg-stroke-soft-200"],
  ["stroke/sub-300", "bg-stroke-sub-300"],
  ["orange/500", "bg-orange-500"],
  ["fill/primary", "bg-fill-primary"],
  ["text/on-primary", "bg-text-on-primary"],
  ["orange/50", "bg-orange-50"],
  ["state/error/base", "bg-state-error-base"],
  ["fill/error", "bg-fill-error"],
  ["state/error/lighter", "bg-state-error-lighter"],
  ["state/success/base", "bg-state-success-base"],
  ["state/success/lighter", "bg-state-success-lighter"],
  ["state/warning/base", "bg-state-warning-base"],
  ["state/warning/lighter", "bg-state-warning-lighter"],
  ["state/information/base", "bg-state-information-base"],
  ["state/information/lighter", "bg-state-information-lighter"],
] as const;

/**
 * The roles the components are written against, each naming the canonical step
 * it now points at. The steps are generated from the Figma file's own text
 * styles — see TYPE-RAMP.md and scripts/generate-type-ramp.mjs — so an alias
 * can no longer carry a number the file does not have.
 */
/**
 * The Library fixture's dates, resolved once outside render.
 *
 * Calling Date.now() in a render body is impure and the lint rule says so.
 * These are relative rather than fixed because the point of the block is the
 * grouping bands — a fixture pinned to 2026 would show three month headings
 * and demonstrate nothing.
 */
const LIBRARY_FIXTURE_NOW = Date.now();
const hoursAgo = (n: number) =>
  new Date(LIBRARY_FIXTURE_NOW - n * 3600_000).toISOString();
const daysAgo = (n: number) =>
  new Date(LIBRARY_FIXTURE_NOW - n * 86400_000).toISOString();

const ramp = [
  ["Display", "text-display font-display", "Cal Sans/4XL · 40/44"],
  ["Page title", "text-page-title font-display", "Cal Sans/3XL · 32/36"],
  ["Section", "text-section", "Onest Semi Bold/XL · 24/32"],
  ["Card title", "text-card-title", "Onest Semi Bold/MD · 18/26"],
  ["Body large", "text-body-large", "Onest Regular/SM · 16/26"],
  ["Body", "text-body", "Onest Regular/XS · 14/20"],
  ["UI label", "text-ui-label", "Onest Medium/XS · 14/20"],
  ["Small", "text-small", "Onest Regular/XS-1 · 12/16"],
  ["Caption", "text-caption", "Onest Regular/XS-1 · 12/16"],
  ["Micro label", "text-micro-label", "Onest Medium/XS-2 · 10/14"],
] as const;

const radii = [
  ["6px", "rounded-6", "Chips, tags"],
  ["10px", "rounded-10", "Small buttons, menu items"],
  ["12px", "rounded-12", "Buttons, inputs, OTP boxes"],
  ["14px", "rounded-14", "Cards, toasts, inline notices"],
  ["18px", "rounded-18", "Dialogs, panels, big cards"],
  ["Full", "rounded-full", "Pills, avatars, status dots"],
] as const;

function Heading({ children }: { children: string }) {
  return (
    <h2 className="text-micro-label uppercase tracking-wide text-text-sub-600">
      {children}
    </h2>
  );
}

function Block({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-4">
      <Heading>{title}</Heading>
      {children}
    </section>
  );
}

/** Everything in the library, rendered once. The page renders it twice. */
function Gallery() {
  return (
    <div className="flex flex-col gap-12 bg-bg-soft-200 p-8">
      <Block title="Colour">
        <div className="flex flex-col gap-1">
          {colourTokens.map(([name, swatch]) => (
            <div key={name} className="flex items-center gap-3">
              <span
                className={`size-8 shrink-0 rounded-6 border border-stroke-soft-200 ${swatch}`}
              />
              <span className="text-small text-text-sub-600">{name}</span>
            </div>
          ))}
        </div>
      </Block>

      <Block title="Type ramp">
        <div className="flex flex-col gap-4">
          {ramp.map(([name, cls, use]) => (
            <div key={name} className="flex flex-col gap-1">
              <span className="text-caption text-text-sub-600">
                {name} → {use}
              </span>
              <span className={`${cls} text-text-strong-950`}>
                Impact measurement is not reporting
              </span>
            </div>
          ))}
        </div>
      </Block>

      <Block title="Radius">
        <div className="flex flex-wrap gap-6">
          {radii.map(([name, cls, use]) => (
            <div key={name} className="flex flex-col gap-2">
              <span className={`block size-16 bg-bg-weak-50 ${cls}`} />
              <span className="text-caption text-text-strong-950">{name}</span>
              <span className="text-caption text-text-sub-600">{use}</span>
            </div>
          ))}
        </div>
      </Block>

      <Block title="Buttons">
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="primary">Primary action</Button>
          <Button variant="secondary">Secondary</Button>
          <Button variant="destructive">Delete everything</Button>
          <Button variant="ghost">Ghost</Button>
          <Button variant="inverse">Open</Button>
        </div>
        <p className="text-small text-text-sub-600">
          Tab to any control: the ring is 2px orange/500, 2px outside the shape,
          and never replaces the border. Hover any of them — the ground darkens
          in light and lightens in dark. The palette has no hover step for a
          weak ground (bg/weak-50 to bg/soft-200 is a 0.8% move in light), so
          this is a brightness shift rather than a token.
        </p>

        <p className="text-caption text-text-sub-600">Disabled</p>
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="primary" disabled>
            Primary action
          </Button>
          <Button variant="secondary" disabled>
            Secondary
          </Button>
          <Button variant="destructive" disabled>
            Delete everything
          </Button>
          <Button variant="ghost" disabled>
            Ghost
          </Button>
          <Button variant="inverse" disabled>
            Open
          </Button>
        </div>
      </Block>

      <Block title="Input">
        <div className="flex max-w-120 flex-col gap-4">
          <Input placeholder="Enter email address" />
          <Input defaultValue="sam@gmail.com" />
          <Input
            id="email-error"
            defaultValue="sam@gmail.com"
            invalid
            helper="That address does not look right."
          />
          <Input defaultValue="sam@gmail.com" disabled />
        </div>
        <p className="text-small text-text-sub-600">
          The error state keeps the weak ground and carries the error on the
          border and the helper text. The design draws it on
          state/error/lighter, which inverts to a saturated red block in dark.
        </p>
      </Block>

      <Block title="Chips and tags">
        <div className="flex flex-wrap items-center gap-2">
          <Chip>Quiz</Chip>
          <Chip>Flashcards</Chip>
          <Chip tone="brand">ADD</Chip>
          <Chip tone="brand">Beta</Chip>
        </div>
      </Block>

      <Block title="Card">
        <div className="flex flex-wrap gap-4">
          <Card className="w-64 p-5">
            <p className="text-card-title text-text-strong-950">Card</p>
            <p className="mt-1 text-body text-text-sub-600">
              Cards, toasts, inline notices — radius 14.
            </p>
          </Card>
          <Card size="panel" className="w-64 p-5">
            <p className="text-card-title text-text-strong-950">Panel</p>
            <p className="mt-1 text-body text-text-sub-600">
              Dialogs, panels, big cards — radius 18.
            </p>
          </Card>
        </div>
      </Block>

      <Block title="Toast">
        <Toast message="Your quiz is ready — 12 questions" action="View" />
      </Block>

      <Block title="Notice">
        <Notice title="Tab order">
          Dashboard: the three source boxes, then the link field, then Library,
          then Recents — left to right, top to bottom, matching what you see.
        </Notice>
      </Block>

      <Block title="Password reset by code">
        <div data-reset-preview className="flex flex-col gap-10">
          <div className="max-w-[440px]"><ResetFlowPreview stage="code" /></div>
          <div className="max-w-[440px]" data-reset-wrong><ResetFlowPreview stage="wrong" /></div>
          <div className="max-w-[440px]"><ResetFlowPreview stage="password" /></div>
          <div className="max-w-[440px]" data-resend-counting><ResetFlowPreview stage="counting" /></div>
          <div className="max-w-[440px]" data-resend-refused><ResetFlowPreview stage="refused" /></div>
        </div>
      </Block>

      <Block title="Ways in">
        <div className="flex flex-wrap gap-source-card-gap">
          <SourceBox
            icon="cloud-upload"
            title="Documents"
            formats="PDF, DOCX, TXT"
            href="/upload"
          />
          <SourceBox
            icon="play-list"
            title="Audio &amp; video"
            formats="MP3, MP4, MOV, WAV"
            href="/upload?tab=audio"
          />
          <SourceBox icon="link-05" title="Link" formats="Any link" />
        </div>
        <p className="text-small text-text-sub-600">
          A box either goes somewhere or says it does not. Documents and Audio
          &amp; video (and Record, on Home) open New source with their own tab
          active; the last box here has nothing behind it, so it is dimmed and
          labelled &ldquo;Not available yet&rdquo;, and that must stay true.
        </p>
      </Block>

      <Block title="Extracted document text">
        <div className="max-w-160 rounded-14 border border-stroke-soft-200 bg-bg-white-0 p-6">
          <DocumentText
            text={`Outputs, outcomes and impact
An output is what you produce — 500 people trained. An outcome is what
changes for them — 340 still using the skill six months later.

1.2 Evidence funders actually weigh
State the counterfactual and how confident you are in it. The three most
common mistakes are:
\u2022 counting activity as though it were change
\u2022 claiming an outcome with no comparison group
\u2022 reporting only the cohort that finished

Confusing the three is the most common error in funding applications.

========================================

A note on honesty
State the counterfactual and how confident you are in it.`}
          />
        </div>
        <p className="text-small text-text-sub-600">
          A PDF text layer has no semantics &mdash; a heading and a sentence
          arrive identical. Only what is recoverable is used: bullet markers, blank-line
          breaks, and short unpunctuated lines whose next line does not continue
          in lower case. The bias is towards paragraph, because promoting a
          wrapped sentence to a heading is worse than missing one. A run of
          decorative characters was a divider in the source, so it becomes one
          here rather than forty equals signs on screen.
        </p>
      </Block>

      <Block title="Citation">
        <div className="flex flex-wrap items-center gap-3">
          <PageChip page={1} />
          <PageChip page={42} />
          <PageChip page={192} />
        </div>
        <div className="max-w-120 rounded-14 border border-stroke-soft-200 bg-bg-white-0 p-5">
          <div className="flex items-start justify-between gap-3">
            <h3 className="text-card-title text-text-strong-950">
              Outputs, outcomes and impact
            </h3>
            <PageChip page={9} />
          </div>
          <p className="mt-2 text-body text-text-sub-600">
            An output is what you produce; an outcome is what changes for the
            people you produced it for.
          </p>
        </div>
        <p className="text-small text-text-sub-600">
          The page number is resolved from the chunk id the model returned, in
          our code. A section citing a chunk we did not send never reaches this
          component — it was rejected before the summary was written.
        </p>
      </Block>

      <Block title="Source cards">
        <div className="grid grid-cols-2 gap-4">
          <SourceCard
            href="/sources/demo"
            kind="document"
            name="Measuring Social Impact: A Practical Guide.pdf"
            size="5.1 MB"
            date="4 hours ago"
            activities={["Summary", "Quiz", "Flashcards"]}
          />
          <SourceCard
            kind="audio-video"
            name="Fieldwork walkthrough.mp4"
            size="48.2 MB"
            date="Monday"
            activities={["Transcript", "Quiz"]}
          />
          <SourceCard
            kind="recording"
            name="Team standup — 14 Aug.m4a"
            size="12.4 MB"
            date="Today, 09:12"
            activities={["Transcript"]}
          />
          <SourceCard
            kind="link"
            name="Impact measurement — session 2"
            size="—"
            date="2 hours ago"
          />
        </div>
      </Block>

      <Block title="Empty state">
        <Card size="panel">
          <EmptyState
            title="Nothing in your library yet"
            body="Every document, recording, video and link you bring into Grasp shows up here, newest first."
            action={<Button variant="primary">Add your first source</Button>}
          />
        </Card>
      </Block>

      <Block title="Loading state">
        <Card size="panel">
          <ProcessingState title="Processing" status="Uploading..." />
        </Card>
      </Block>

      <Block title="Library — history list">
        <div className="flex h-140 flex-col overflow-hidden rounded-14 border border-stroke-soft-200 bg-bg-white-0 p-4">
          <LibraryList
            fixture
            sources={[
              {
                id: "a",
                kind: "audio",
                title: "Impact measurement — session 2.mp3",
                size_bytes: 18.7 * 1024 * 1024,
                created_at: hoursAgo(1),
                has_transcript: true,
                activities: [{ kind: "summary" }, { kind: "quiz" }],
              },
              {
                id: "b",
                kind: "document",
                title: "Measuring Social Impact: A Practical Guide.pdf",
                size_bytes: 5.1 * 1024 * 1024,
                created_at: hoursAgo(4),
                activities: [{ kind: "summary" }, { kind: "quiz" }, { kind: "flashcards" }],
              },
              {
                id: "c",
                kind: "video",
                title: "Fieldwork walkthrough.mp4",
                size_bytes: 48.2 * 1024 * 1024,
                created_at: daysAgo(3),
                has_transcript: true,
                activities: [{ kind: "quiz" }],
              },
              {
                id: "d",
                kind: "document",
                title: "Grant report template.docx",
                size_bytes: 5.1 * 1024 * 1024,
                created_at: daysAgo(80),
                activities: [{ kind: "summary" }],
              },
            ]}
          />
        </div>
        <p className="text-small text-text-sub-600">
          History, not folders. Rows rather than cards: a snippet is a glance
          and a library is a search, so the full page earns the density —
          about two and a half times as many sources per screen. Type something
          absent into the search to see the no-results state; the tabs filter
          by kind and audio and video share one.
        </p>
      </Block>

      <Block title="Library — nothing in it yet">
        <div className="flex h-100 flex-col overflow-hidden rounded-14 border border-stroke-soft-200 bg-bg-white-0 p-4">
          <LibraryList fixture sources={[]} />
        </div>
        <p className="text-small text-text-sub-600">
          The tabs and the search are absent here, not disabled: a filter over
          nothing is a control that cannot do anything.
        </p>
      </Block>

      <Block title="Quiz setup form">
        <div className="flex flex-wrap gap-4">
          {(["limited", "replaces", "short", "failed", "roomy"] as const).map((scenario) => (
            <div
              key={scenario}
              className="flex h-200 w-114 max-w-full flex-col rounded-14 border border-stroke-soft-200 bg-bg-white-0 p-5"
            >
              <p className="mb-3 text-micro-label uppercase tracking-wide text-text-sub-600">
                {scenario}
              </p>
              <QuizSetupPreview scenario={scenario} />
            </div>
          ))}
        </div>
        <p className="text-small text-text-sub-600">
          380:13884, as corrected. The capacity call is asked first and Generate
          waits for it; counts the document cannot support are disabled and the
          reason sits under the field, so the 422 is never sent. Topics defaults to
          this document and never offers other documents. There is no Title field: a quiz
          is named after its scope and the date, like a deck.
        </p>
      </Block>

      <Block title="Summary — stopped partway (no cause named)">
        <div className="flex max-w-[640px] flex-col gap-4">
          <Notice title="This stopped part-way">{summaryStalled("reading", null)}</Notice>
          <Notice title="This stopped part-way">{summaryStalled("writing", null)}</Notice>
          <Notice title="This stopped part-way">{summaryStalled("reading", "audio")}</Notice>
        </div>
      </Block>

      <Block title="Quiz — generating, stalled and failed">
        <div className="flex flex-wrap gap-4">
          {[
            { name: "generating", node: <GeneratingPanel copy={QUIZ_GENERATING_COPY} done={4} total={10} stalled={false} cancelling={false} /> },
            { name: "stalled", node: <GeneratingPanel copy={QUIZ_GENERATING_COPY} done={4} total={10} stalled cancelling={false} /> },
            { name: "failed", node: <FailedPanel copy={QUIZ_FAILED_COPY} busy={false} /> },
          ].map((s) => (
            <div
              key={s.name}
              className="flex h-176 w-114 max-w-full flex-col rounded-14 border border-stroke-soft-200 bg-bg-white-0 p-5"
            >
              <p className="mb-3 text-micro-label uppercase tracking-wide text-text-sub-600">{s.name}</p>
              {s.node}
            </div>
          ))}
        </div>
        <p className="text-small text-text-sub-600">
          380:14164 with its progress count and Cancel, and 5624:7642. The bar is
          questions written out of questions asked for; the line under it is the
          same number in words. Stalled adds one sentence and nothing else — the
          Cancel beside it is what makes that sentence something the reader can act
          on. The failure frame&apos;s third line, about scanned pages, is not shown:
          for a quiz it cannot be true.
        </p>
      </Block>

      <Block title="Flashcards — deck home and the waiting moment">
        <div className="flex flex-wrap gap-4">
          {DECK_FRAMES.map((f) => (
            <div
              key={f.name}
              className="flex h-176 w-114 max-w-full flex-col gap-4 rounded-14 border border-stroke-soft-200 bg-bg-white-0 p-5"
            >
              <p className="text-micro-label uppercase tracking-wide text-text-sub-600">{f.name}</p>
              <div className="flex min-h-0 flex-1 flex-col">{f.node}</div>
            </div>
          ))}
        </div>
        <p className="text-small text-text-sub-600">
          5986:7487, 5992:7624, 5986:9431 and 5986:9674. One component for 02, 05, 10
          and 11: the words are a function of the deck&apos;s counts. The next-due
          sentence reads &ldquo;tomorrow&rdquo;, &ldquo;on Friday&rdquo; (two to six
          days) or &ldquo;in 9 days&rdquo;, and is dropped when nothing is coming. The
          kind line about cards waiting appears only when the oldest due card is three
          or more days past its due date, however many are due. The waiting screen is
          mine, flagged.
        </p>
      </Block>

      <Block title="Flashcards — review, session done and all cards">
        <div className="flex flex-wrap gap-4">
          {REVIEW_FRAMES.map((f) => (
            <div
              key={f.name}
              className="flex h-224 w-114 max-w-full flex-col gap-3 rounded-14 border border-stroke-soft-200 bg-bg-white-0 p-5"
            >
              <p className="text-micro-label uppercase tracking-wide text-text-sub-600">{f.name}</p>
              <div className="flex min-h-0 flex-1 flex-col">{f.node}</div>
            </div>
          ))}
        </div>
        <p className="text-small text-text-sub-600">
          5986:8212, 5986:8490, 5986:8786, 5986:9064 and 5986:9917. The strip across the
          card is on `fill/primary` with `text/on-primary`: the frame draws white 14px text
          on it (3.16:1), flagged for the design to move. The page and the verbatim
          evidence sit in their own card as quotations; the explanation (Grasp&apos;s own
          words) is plain text beside the toggle, and the toggle hides it alone. No
          control edits or removes a card.
        </p>
      </Block>

      <Block title="Flashcards — setup form">
        <div className="flex flex-wrap gap-4">
          {(["limited", "replaces", "short", "failed", "roomy", "starting"] as const).map((scenario) => (
            <div
              key={scenario}
              className="flex h-216 w-114 max-w-full flex-col rounded-14 border border-stroke-soft-200 bg-bg-white-0 p-5"
            >
              <p className="mb-3 text-micro-label uppercase tracking-wide text-text-sub-600">
                {scenario}
              </p>
              <FlashcardSetupPreview scenario={scenario} />
            </div>
          ))}
        </div>
        <p className="text-small text-text-sub-600">
          380:17637 and 380:19701, as redrawn on 6 Oct: headed &ldquo;Generate
          Flashcards&rdquo;, Topics (the same list the quiz offers) and a count that
          starts unchosen, with Generate under the last field. There is no Title: the
          deck is named &ldquo;&lt;scope&gt; &middot; &lt;date&gt;&rdquo;, never typed.
          Counts above capacity are disabled with the reason under the field; below the
          smallest every count is, and Generate stays visible and disabled.
          &ldquo;starting&rdquo; is the button while the start request is in flight.
        </p>
      </Block>

      <Block title="Flashcards — generating at zero, stalled and failed">
        <div className="flex flex-wrap gap-4">
          {[
            { name: "generating, the first frame", node: <GeneratingPanel copy={FLASHCARDS_GENERATING_COPY} done={0} total={10} stalled={false} cancelling={false} /> },
            { name: "generating, 4 of 10", node: <GeneratingPanel copy={FLASHCARDS_GENERATING_COPY} done={4} total={10} stalled={false} cancelling={false} /> },
            { name: "stalled", node: <GeneratingPanel copy={FLASHCARDS_GENERATING_COPY} done={4} total={10} stalled cancelling={false} /> },
            { name: "failed", node: <FailedPanel copy={FLASHCARDS_FAILED_COPY} busy={false} /> },
          ].map((s) => (
            <div
              key={s.name}
              className="flex h-176 w-114 max-w-full flex-col rounded-14 border border-stroke-soft-200 bg-bg-white-0 p-5"
            >
              <p className="mb-3 text-micro-label uppercase tracking-wide text-text-sub-600">{s.name}</p>
              {s.node}
            </div>
          ))}
        </div>
        <p className="text-small text-text-sub-600">
          380:17142 with 5944:7332 and 5944:7333. The same component as the quiz&apos;s,
          with the flashcards&apos; words. The first frame is &ldquo;0 of 10 cards
          written&rdquo;: Cancel is live from it, and the count names the target. It
          stays at zero for the length of the first batch (10-18 s in the real runs),
          a known rough edge.
        </p>
      </Block>

      <Block title="Quiz — taking it">
        <div className="flex flex-wrap gap-4">
          {QUIZ_TAKE_FIXTURES.map((f) => (
            <div
              key={f.name}
              className="flex h-224 w-114 max-w-full flex-col rounded-14 border border-stroke-soft-200 bg-bg-white-0 p-5"
            >
              <p className="mb-3 text-micro-label uppercase tracking-wide text-text-sub-600">{f.name}</p>
              {f.node}
            </div>
          ))}
        </div>
        <p className="text-small text-text-sub-600">
          422:3461, 422:4411, 422:4097 and 380:15464. Every state is a border and a
          mark, never colour alone and never the frame&apos;s tinted fills. The quoted
          evidence has a left rule and quotation marks; the explanation under it is
          plain, so the document&apos;s words and Grasp&apos;s are told apart at a
          glance. The streak is the current run and is hidden below two.
        </p>
      </Block>

      <Block title="Panel — welcome, tool homes and file history">
        <div className="flex flex-wrap gap-4">
          {PANEL_FRAMES.map((f) => (
            <div
              key={f.name}
              className="flex h-176 w-114 max-w-full flex-col gap-4 rounded-14 border border-stroke-soft-200 bg-bg-white-0 p-5"
            >
              <p className="text-micro-label uppercase tracking-wide text-text-sub-600">{f.name}</p>
              <p className="truncate text-ui-label text-text-sub-600">{panelTitle(f.view, "document")}</p>
              {f.view === "welcome" ? null : (
                <div className="-mt-2 shrink-0">
                  <ActivityPills selected={f.selected} made={f.made ?? []} className="px-0 py-0" />
                </div>
              )}
              <div className="flex min-h-0 flex-1 flex-col">{f.node}</div>
            </div>
          ))}
        </div>
        <p className="text-small text-text-sub-600">
          5986:7255, 6012:8974, 6012:9274, 380:14966, 6012:9520 and 5972:14335. The
          panel opens on the welcome (level 1); a chip opens a tool&apos;s home
          (level 2) whether or not that tool has a result; the history screen
          (level 3) is reached from a home&apos;s history row and its chips switch tool
          in place. Flashcards carry no history card and their history line does not
          say a new one replaces the last. There is no &ldquo;back to History&rdquo;
          button anywhere. The welcome has no ask box. This block cannot exercise a
          real row, a real watcher, a real 202 or a real server error: those need
          a session.
        </p>
      </Block>

      <Block title="Partial summary notice">
        <div className="flex flex-col gap-4">
          <PartialNotice
            pages={[1, 2, 3, 4, 6, 7, 9, 10, 11, 12, 13, 14, 17, 18, 19, 20]}
            total={20}
            errorCode="incomplete_coverage"
          />
          <PartialNotice
            pages={[1, 2, 3]}
            total={20}
            errorCode="no_credit"
          />
          <PartialNotice
            pages={[1, 2, 3, 4, 5]}
            total={20}
            errorCode="generation_rate_limited"
          />
          <PartialNotice
            pages={[
              1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 15, 16, 17, 18, 19,
            ]}
            total={20}
            errorCode="pages_without_content"
          />
          <PartialNotice
            pages={[
              1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 16, 17, 18, 19, 20,
            ]}
            total={20}
            errorCode="pages_not_summarised"
          />
        </div>
        <p className="text-small text-text-sub-600">
          Sits above the summary, which renders normally underneath — the
          content is real, so this is not an error block. The count leads and
          the missing pages follow, because the pages a reader has to go and
          read themselves are the useful fact. Page numbers come only from the
          sections on screen, so a gap is never bridged. The middle one offers
          no Try again: nothing the reader presses can put credit on an
          account, and a button that cannot succeed is its own small lie. Nor
          does the last one, for the same reason — those pages were asked
          about directly and the answer was that there is nothing on them,
          which is not a failure to retry. The last one is what gets said
          instead when the page plainly has text: “had nothing to
          summarise” is a claim about the document and needs evidence,
          “couldn’t be summarised” is a claim about us and
          needs none.
        </p>
      </Block>

      <Block title="Delete a source — the confirm">
        <DeleteSourceDialogPreview />
        <p className="text-small text-text-sub-600">
          The one destructive thing in Grasp, so the copy is the feature. The
          frame writes out all three activities; most sources have one or none,
          and naming a quiz that was never made is the same false claim as
          telling a reader page 15 was empty. The sentence shape is the
          frame&rsquo;s and only the list moves — and the empty case changes both
          sentences, because two openings of &ldquo;Nothing&rdquo; read badly.
          Focus opens on <em>Keep it</em>: the action cannot be undone, so the
          key already under a reader&rsquo;s finger must land on the safe half.
          The badge&rsquo;s disc is <code>bg/weak-50</code>, not the drawn
          <code> state/error/lighter</code> — that token inverts, which puts the
          mark at 1.14:1 against its own background in dark.
        </p>
      </Block>

      <Block title="Activity pills — made, not made, open">
        <div className="flex flex-col gap-2 rounded-14 border border-stroke-soft-200 bg-bg-white-0 py-1">
          <ActivityPills selected={null} made={[]} />
          <ActivityPills selected={null} made={["summary"]} />
          <ActivityPills selected="summary" made={["summary"]} />
          <ActivityPills selected="flashcards" made={["quiz", "flashcards", "summary"]} />
          <ActivityPills selected="quiz" made={[]} />
        </div>
        <p className="text-small text-text-sub-600">
          Five rows: nothing made yet, a summary that exists, that summary
          open, then Flashcards open with all three made, and Quiz open. A selected chip
          is a grey ground plus the stroke; an unselected one carries the stroke only. On a phone the pills are the whole route to an activity, so they
          also have to answer the question History answers everywhere else —
          whether tapping opens something or starts something. Three identical
          pills cannot. The dot is the Library row&rsquo;s chip in the space a
          pill has: a fill means selected, so &ldquo;already made&rdquo; cannot be one.
        </p>
      </Block>

      <Block title="Selection menu — over a selection">
        <div className="flex flex-wrap items-center gap-6">
          <SelectionMenuPreview canRead />
          <SelectionMenuPreview canRead={false} />
        </div>
        <p className="text-small text-text-sub-600">
          From &ldquo;Selection menu&rdquo; (5636:7362 / 5644:16734). Three items:
          the frame&rsquo;s fourth, &ldquo;Ask about this&rdquo;, is dropped:
          asking is not being built. The second menu is a selection that
          could not be placed in the stored text: Read from here and Read
          selection are withdrawn rather than guessed at, and Copy stays. Ground
          is <code>bg/strong-950</code> with <code>text/white-0</code> ink, so in
          light the menu is dark and <em>in dark it is light</em> &mdash; the
          same behaviour as the toast. Type is <code>onest-medium-xs</code>{" "}
          (14/20); the frame draws 13/18, which is not a step in the ramp.
        </p>
      </Block>

      <Block title="Reader toolbar — the two floating bars">
        <ReaderToolbarPreview />
        <p className="text-small text-text-sub-600">
          From &ldquo;Document&rdquo; (380:15215), at the frame&rsquo;s own 680px
          container width &mdash; the source block below renders in one of two
          gallery columns, which leaves a reading pane far narrower than any
          real screen. <code>justify-between</code>, not a fixed gap: the pills
          pin to the edges of the pane. Left pill 429&times;46, right 213&times;44,
          inner gaps 14 and 12. The index icon is <code>menu-02</code> and the
          panel opens <em>upward</em>, because the bar floats near the bottom of
          the page. Zoom, the grid-of-pages view, Read Aloud and Share are drawn
          and disabled: each is its own piece, and a control that silently does
          nothing is worse than one that says why. Below <code>lg</code> none of
          this renders &mdash; mobile keeps its own bar, per 5727:3802.
        </p>
      </Block>

      <Block title="Index — a real outline, an inferred one, and none">
        <div className="flex flex-wrap items-start gap-4">
          <SourceIndex
            outline={[
              { title: "Introduction", page: 1, level: 0 },
              { title: "Outputs, outcomes and impact", page: 2, level: 0 },
              { title: "1.2 The counterfactual", page: 3, level: 1 },
            ]}
            pages={GALLERY_PAGES.map((text, i) => ({ page: i + 1, text }))}
            currentPage={2}
            view="text"
          />
          <SourceIndex
            outline={null}
            pages={GALLERY_PAGES.map((text, i) => ({ page: i + 1, text }))}
            currentPage={2}
            view="text"
          />
          <SourceIndex
            outline={null}
            pages={[{ page: 1, text: "a sentence with no heading in it at all." }]}
            currentPage={1}
            view="text"
          />
        </div>
        <p className="text-small text-text-sub-600">
          Left is the PDF&rsquo;s own contents page, read at extraction time.
          Middle is what we can recover from the text when there is no outline
          &mdash; and it is missing &ldquo;Introduction&rdquo;, because the
          heading rule will not promote a single word rather than risk
          inventing one. That is the right trade and it is exactly why the two
          must not look the same: a reader who cannot find a section has to be
          able to tell whether the document lacks it or whether Grasp did.
          Right is a document with no headings at all &mdash; it says so, and
          lists nothing. It used to fall back to a page list, which claimed a
          structure the document does not have; the right pill already
          navigates pages. The middle and right panels carry their limit in
          words; the left one needs no caveat.
        </p>
      </Block>

      <Block title="Paste text — the Document tab's second pill, and a pasted text's reader">
        <div className="flex flex-col gap-6" data-pasted-gallery="">
          <PasteText value="" />
          <PasteText value={"Plain words about outputs and outcomes. ".repeat(12)} />
          <PasteText value={"a".repeat(100_050)} />
        </div>
        <div
          style={{ transform: "translateZ(0)" }}
          className="relative flex h-160 overflow-hidden rounded-14 border border-stroke-soft-200 bg-bg-soft-200"
        >
          <SourceBody
            title="Measuring social impact"
            pageCount={GALLERY_PAGES.length}
            pdfUrl={null}
            numberedParts
            initialMade={["summary"]}
            initialView="text"
            pages={GALLERY_PAGES.map((text, i) => ({ page: i + 1, text }))}
            outline={null}
            summary={
              <div className="flex flex-col gap-2">
                <h3 className="text-card-title text-text-strong-950">Document Overview</h3>
                <p className="text-body text-text-sub-600">A pasted text cites parts, not pages. Tap a chip to be taken to the part and see it marked.</p>
                <div className="flex gap-2">
                  <PageChip page={1} />
                  <PageChip page={3} />
                </div>
              </div>
            }
          />
        </div>
      </Block>

      <Block title="Source — mobile chrome and the summary sheet">
        {/* Same translateZ trick as the drawer: this box becomes the
            containing block for the sheet's position:fixed so it stays in the
            gallery. pdfUrl is set but the opening view is Text, so the toggle
            renders and pdfjs is never asked for a file that is not there. */}
        <div
          style={{ transform: "translateZ(0)" }}
          className="relative flex h-160 overflow-hidden rounded-14 border border-stroke-soft-200 bg-bg-soft-200"
        >
          <SourceBody
            title="Measuring Social Impact: A Practical Guide"
            pageCount={GALLERY_PAGES.length}
            pdfUrl="/not-fetched-in-the-gallery.pdf"
            initialMade={["summary"]}
            initialView="text"
            /* Three pages, not one, and pageCount follows them. A fixture
               claiming 18 pages while rendering one cannot show the page
               readout tracking a scroll — and a gallery that lies about its
               own data hides the bug it exists to catch. */
            pages={GALLERY_PAGES.map((text, i) => ({ page: i + 1, text }))}
            /* null, so the gallery shows the INFERRED index and its caveat —
               the case a real outline would hide. */
            outline={null}
            summary={
              <div className="flex flex-col gap-2">
                <h3 className="text-card-title text-text-strong-950">
                  Document Overview
                </h3>
                <p className="text-body text-text-sub-600">
                  A practical guide to proving social impact: outputs versus
                  outcomes, the counterfactual, and the evidence funders weigh.
                </p>
                <div>
                  <PageChip page={1} />
                </div>
              </div>
            }
          />
        </div>
        <p className="text-small text-text-sub-600">
          Below 1280px the summary was unreachable — it lived in the right
          panel, which is xl:block, so a phone had no summary on screen and no
          way to one. It is the same component either way: a panel at xl and
          up, a sheet over the document below. Tap Summary to raise it. Expanded,
          a dim overlay covers the whole screen and the chevron minimises it
          to a bar; the chevron on the bar, or anywhere on it, brings it back, the x
          closes it, and dragging down closes either. A page chip minimises
          the sheet and jumps the document behind. The gallery renders every block twice, so the two
          columns share the page id this fixture needs — a chip in the dark
          column scrolls the light one. That is an artefact of showing it here,
          not of the component.
        </p>
      </Block>

      <Block title="Audio source — player, Chapters and Transcripts">
        <div className="rounded-14 border border-stroke-soft-200 bg-bg-white-0 p-6">
          <MediaReader
            audioUrl={null}
            durationMs={80000}
            segments={[
              { id: 0, text: "Today we look at how a venture shows that the change it claims is real.", start_ms: 0, end_ms: 6200 },
              { id: 1, text: "First, outputs and outcomes.", start_ms: 6200, end_ms: 9800 },
              { id: 2, text: "Then impact.", start_ms: 9800, end_ms: 12000 },
            ]}
            chapters={[
              { title: "Why proof matters", start_ms: 0, end_ms: 9800, description: "What a funder wants to see before they believe a claim." },
              { title: "Outputs and outcomes", start_ms: 9800, end_ms: 12000, description: "The difference between what was done and what changed." },
            ]}
            noun="audio"
          />
        </div>
        <div className="rounded-14 border border-stroke-soft-200 bg-bg-white-0 p-6">
          <MediaReader audioUrl={null} durationMs={12000} segments={[]} chapters={null} noun="audio" />
        </div>
      </Block>

      <Block title="Record — the real recorder (asks for your microphone; nothing is uploaded here)">
        {/* 11 Nov 2026. The real mic check and the real MediaRecorder; Stop shows what it made instead of sending it. Driven by `npm run check:recording-ui`. */}
        <div className="rounded-14 border border-stroke-soft-200 bg-bg-white-0">
          <RecorderPreview />
        </div>
      </Block>

      <Block title="Record — Stop hands the recording to a saving screen (the leave guard must stay silent)">
        {/* 11 Nov 2026. The structure the upload screen has at Stop; driven by `npm run check:recording-ui`. */}
        <div className="rounded-14 border border-stroke-soft-200 bg-bg-white-0">
          <RecordingHandoffPreview />
        </div>
      </Block>

      <Block title="Record — after Stop: transcribing, transcription didn't finish, couldn't save">
        <div className="grid gap-6 lg:grid-cols-3">
          {(["transcribing", "failed", "not_saved"] as const).map((state) => (
            <div key={state} className="rounded-14 border border-stroke-soft-200 bg-bg-white-0">
              <RecordingScreensPreview state={state} />
            </div>
          ))}
        </div>
      </Block>

      <Block title="Chapters tab, empty — three reasons, three sentences">
        {/* 11 Nov 2026. Asked and found nothing worth dividing (a judgement); never asked because the recording is too short (a fact); asked and failed
            (the existing wording). The page tells them apart with the run's recorded chapters outcome. */}
        <div className="grid gap-6 lg:grid-cols-3">
          {(
            [
              ["Asked, found nothing", [], "nothing_to_divide"],
              ["Never asked: too short", null, "skipped_too_short"],
              ["Asked and failed", null, "rejected_unparseable"],
            ] as const
          ).map(([label, chapters, outcome]) => (
            <div key={label} className="rounded-14 border border-stroke-soft-200 bg-bg-white-0 p-4">
              <p className="mb-3 text-small text-text-sub-600">{label}</p>
              <MediaReader audioUrl={null} durationMs={30000} segments={[{ id: 0, text: "A short note.", start_ms: 0, end_ms: 4000 }]} chapters={chapters as never} chaptersOutcome={outcome} noun="video" />
            </div>
          ))}
        </div>
      </Block>

      <Block title="Audio source — a listening copy that arrives after the page is open">
        {/* 10 Nov 2026. The player mounts with no audio, and the URL turns up 600 ms later with the component kept, as it does when a listening copy
            finishes uploading while the page is open. It used to freeze (no position, no play state); `npm run check:player` plays it in a browser. */}
        <div className="rounded-14 border border-stroke-soft-200 bg-bg-white-0 p-6">
          <LateAudioPreview />
        </div>
      </Block>

      <Block title="Video source — the player pins, its controls on the picture, the thumbnail on a later visit">
        {/* 10 Nov 2026. The video is never uploaded: it plays from the reader's own file, and on a later visit the page shows the thumbnail
            Grasp kept with Sam's sentence and "Choose the file again". The picture is NOT pinned: it scrolls away with the list and leaves
            only the bar and the tabs, so the second frame is a scroll pane with enough lines to try it. The poster is drawn here (an inline
            SVG), because a real thumbnail is a signed URL for a real source. Nothing here reaches the server. */}
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="rounded-14 border border-stroke-soft-200 bg-bg-white-0 p-4 sm:p-6">
            <MediaReader
              audioUrl={null}
              durationMs={80000}
              segments={[{ id: 0, text: "Today we look at how a venture shows that the change it claims is real.", start_ms: 0, end_ms: 6200 }]}
              chapters={[{ title: "Why proof matters", start_ms: 0, end_ms: 9800, description: "What a funder wants to see before they believe a claim." }]}
              noun="video"
              video={{
                poster: VIDEO_POSTER,
                localSrc: null,
                missing: <VideoChooser sourceId="demo" sizeBytes={400_000_000} durationMs={80000} copyState="ready" cannotPlay={false} />,
              }}
            />
          </div>
          <LocalVideoPreview />
          <div className="h-[560px] overflow-y-auto rounded-14 border border-stroke-soft-200 bg-bg-white-0 p-4 sm:p-6">
            <MediaReader
              audioUrl={null}
              durationMs={600000}
              initialTab="transcripts"
              segments={Array.from({ length: 40 }, (_, i) => ({
                id: i,
                text: `Line ${i + 1}: the speaker explains how an output is what a programme produces and an outcome is what changes for the people it reaches.`,
                start_ms: i * 15000,
                end_ms: (i + 1) * 15000,
              }))}
              chapters={null}
              noun="video"
              video={{ poster: VIDEO_POSTER, localSrc: null, missing: <VideoChooser sourceId="demo2" sizeBytes={400_000_000} durationMs={600000} copyState="ready" cannotPlay={false} /> }}
            />
          </div>
          <div className="rounded-14 border border-stroke-soft-200 bg-bg-white-0 p-4 sm:p-6">
            <p className="mb-3 text-small text-text-sub-600">A file the browser refused: the sound plays, and it says so</p>
            <MediaReader
              audioUrl={null}
              durationMs={80000}
              segments={[]}
              chapters={null}
              noun="video"
              video={{ poster: VIDEO_POSTER, localSrc: null, missing: <VideoChooser sourceId="demo3" sizeBytes={400_000_000} durationMs={80000} copyState="ready" cannotPlay /> }}
            />
          </div>
          <div className="flex flex-col gap-4">
            <LibraryRow
              source={{ id: "v1", kind: "video", title: "Impact measurement — session 2", size_bytes: 48_200_000, created_at: "2026-11-09T10:00:00Z", activities: [{ kind: "summary" }], thumbnail_url: VIDEO_POSTER }}
            />
            <LibraryRow source={{ id: "v2", kind: "video", title: "A video whose frame could not be read", size_bytes: 12_400_000, created_at: "2026-11-09T09:00:00Z", activities: [] }} />
            <div className="max-w-xs">
              <SourceCard kind="audio-video" name="Impact measurement — session 2" size="48.2 MB" date="Monday" activities={["Transcript", "Summary"]} thumbnail={VIDEO_POSTER} />
            </div>
          </div>
        </div>
      </Block>

      <Block title="Audio source — the scope picker follows the range">
        {/* 10 Nov 2026. With no part picked the picker reads "The whole audio"; with one it NAMES THE STRETCH, and nothing else on the form
            claims the whole file. The player and the picker read one value. Nothing here reaches the server. */}
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="flex flex-col gap-2">
            <p className="text-small text-text-sub-600">Quiz, no part picked</p>
            <QuizSetupPreview scenario="roomy" audio={{ part: null }} />
          </div>
          <div className="flex flex-col gap-2">
            <p className="text-small text-text-sub-600">Quiz, a part picked</p>
            <QuizSetupPreview scenario="short" audio={{ part: { startMs: 20_000, endMs: 50_000 } }} />
          </div>
          <div className="flex flex-col gap-2">
            <p className="text-small text-text-sub-600">Flashcards, no part picked</p>
            <FlashcardSetupPreview scenario="roomy" audio={{ part: null }} />
          </div>
          <div className="flex flex-col gap-2">
            <p className="text-small text-text-sub-600">Flashcards, a part picked, carries only a few</p>
            <FlashcardSetupPreview scenario="short" audio={{ part: { startMs: 20_000, endMs: 50_000 } }} />
          </div>
        </div>
      </Block>

      <Block title="Audio source — the menu, and choosing a range">
        {/* 10 Nov 2026. The dots open Select Part and Delete. Select Part puts two handles on the scrubber and a From/To row under the
            player. The first card is a fresh source (open the menu); the second already has a range remembered, so its handles and its
            row are showing: a range is never hidden state. Nothing here reaches the server. */}
        <div className="rounded-14 border border-stroke-soft-200 bg-bg-white-0 p-6">
          <MediaReaderRangePreview applied={null} durationMs={80_000} />
        </div>
        <div className="rounded-14 border border-stroke-soft-200 bg-bg-white-0 p-6">
          <MediaReaderRangePreview applied={{ startMs: 20_000, endMs: 50_000 }} durationMs={80_000} />
        </div>
      </Block>

      <Block title="Audio source — pinned player over a long list">
        {/* 9 Nov 2026. The player and the tabs stay at the top of the pane and the list scrolls under them. The box is the pane in
            miniature: a fixed height that scrolls, so the gallery shows the pinned ground and a row scrolled to. */}
        {/* The scroller has no padding of its own and the content is padded by a div inside it: the real pane's shape. A sticky element
            sticks inside the scroller's padding, so a padded scroller would pin the player 32px down. */}
        <div data-pane-fixture="" className="h-120 overflow-y-auto rounded-14 border border-stroke-soft-200 bg-bg-white-0">
          <div className="px-4 py-5 sm:p-8">
          <MediaReader
            audioUrl={null}
            durationMs={1_800_000}
            segments={Array.from({ length: 40 }, (_, i) => ({
              id: i,
              text: `Line ${i + 1}: a stretch of what was said about how a venture shows that the change it claims is real, and what a funder wants to see before they believe it.`,
              start_ms: i * 45_000,
              end_ms: i * 45_000 + 44_000,
            }))}
            chapters={Array.from({ length: 12 }, (_, i) => ({
              title: `Chapter ${i + 1}: what proof looks like`,
              start_ms: i * 150_000,
              end_ms: i * 150_000 + 149_000,
              description: "What a funder wants to see before they believe a claim, and what the venture can honestly show.",
            }))}
            noun="audio"
          />
          </div>
        </div>
      </Block>

      <Block title="Audio source — still being made, and playback not ready">
        {/* 9 Nov 2026. The Chapters tab says "not yet" while the work is going, never "couldn't"; the notices are the playback file's
            states. The notices are the real words from noticeFor, in the real Notice. */}
        <div className="rounded-14 border border-stroke-soft-200 bg-bg-white-0 p-6">
          <MediaReader
            audioUrl={null}
            durationMs={80000}
            segments={[{ id: 0, text: "Today we look at how a venture shows that the change it claims is real.", start_ms: 0, end_ms: 6200 }]}
            chapters={null}
            noun="audio"
            pending
          />
        </div>
        <div className="rounded-14 border border-stroke-soft-200 bg-bg-white-0 p-6">
          <MediaReader audioUrl={null} durationMs={12000} segments={[]} chapters={null} noun="audio" pending />
        </div>
        <div className="flex flex-col gap-4 rounded-14 border border-stroke-soft-200 bg-bg-white-0 p-6">
          {(["uploading", "failed"] as const).map((state) => {
            const words = noticeFor(state);
            return words ? (
              <div key={state} className="flex flex-col items-start gap-3">
                <Notice title={words.title}>{words.body}</Notice>
                {words.canAddAgain ? <Button variant="secondary">Choose the file again</Button> : null}
              </div>
            ) : null;
          })}
        </div>
      </Block>

      <Block title="New source — the audio tab">
        {/* The real screen. Choose the audio tab: in a browser with no WebCodecs the picker is off and the browser is named before any file. */}
        <div className="rounded-14 border border-stroke-soft-200 bg-bg-white-0">
          <DocumentUpload />
        </div>
      </Block>

      <Block title="Links — the row in every state (Home and the fourth New source tab)">
        <div className="flex flex-col gap-6" data-link-gallery="">
          <LinkBoxView state={{ s: "idle" }} value="" />
          <LinkBoxView state={{ s: "checking", url: "https://en.wikipedia.org/wiki/Impact_assessment" }} value="https://en.wikipedia.org/wiki/Impact_assessment" />
          <LinkBoxView
            state={{ s: "preview", url: "https://en.wikipedia.org/wiki/Impact_assessment", preview: { url: "https://en.wikipedia.org/wiki/Impact_assessment", title: "Impact assessment - Wikipedia", host: "en.wikipedia.org", kind: "web page", image: null, words: 1240 } }}
            value="https://en.wikipedia.org/wiki/Impact_assessment"
          />
          <LinkBoxView
            state={{ s: "adding", url: "https://www.scientificamerican.com/article/how-we-learn/", preview: { url: "https://www.scientificamerican.com/article/how-we-learn/", title: "Psychologists Identify the Best Ways to Study, and a Very Long Title That Has To Truncate On A Phone", host: "scientificamerican.com", kind: "article", image: null, words: 2477 } }}
            value="https://www.scientificamerican.com/article/how-we-learn/"
          />
          {(["unreachable", "not_public", "unreadable", "too_little", "invalid", "service", "gone", "session"] as const).map((reason) => (
            <LinkBoxView key={reason} state={{ s: "failed", url: "https://www.youtube.com/watch?v=Kx3rW9Qm2Vs", reason }} value="https://www.youtube.com/watch?v=Kx3rW9Qm2Vs" />
          ))}
        </div>
      </Block>

      <Block title="New source — the whole screen: pane header, underline tabs, and the disabled panel (from 1280px)">
        {/* Desktop chrome only: below xl the screen is the upload card alone (the block above), and a 1180px box in a phone-width gallery widens the whole page. */}
        {/* The panel and the pane header are desktop chrome (xl and lg), so this box is as wide as the screen's two panes need and scrolls sideways rather than squeezing them. */}
        <div className="hidden w-full max-w-full min-w-0 overflow-x-auto xl:block">
          <div className="flex h-190 w-295 shrink-0 gap-2 rounded-14 bg-bg-soft-200 p-2" data-new-source-screen="">
            <UploadShell />
          </div>
        </div>
      </Block>

      <Block title="Mobile navigation">
        {/* translateZ makes this box the containing block for the drawer's
            position:fixed, so it stays in the gallery instead of covering the
            page. The component is lg:hidden, so this is empty above 1024px —
            it is a mobile-only surface and the 360px overflow check is what
            actually exercises it. */}
        <div
          style={{ transform: "translateZ(0)" }}
          className="relative h-140 overflow-hidden rounded-14 border border-stroke-soft-200 bg-bg-soft-200 lg:hidden"
        >
          <MobileNav
            user={{ name: "Samuel Balogun", email: "Sam@gmail.com" }}
            recent={[
              { id: "demo", title: "Measuring Social Impact: A Practical Guide" },
            ]}
          />
        </div>
        <p className="text-small text-text-sub-600">
          Below 1024px the sidebar has nowhere to stand, so it becomes a 296px
          drawer opened from the hamburger. Tap it to open, tap outside to
          close. This is the only route to Library, Recent and sign-out on a
          phone, which is why it is here rather than only on a real screen.
          Above 1024px this block is empty by design.
        </p>
      </Block>

      <Block title="Sidebar — no sources yet">
        <div className="h-160 w-66">
          <Sidebar activeHref="/home" />
        </div>
        <p className="text-small text-text-sub-600">
          A new account has nothing in Recent, so the section is absent rather
          than showing a title. The frames draw a document here even on first
          run, which is what shipped once.
        </p>
      </Block>

      <Block title="Sidebar">
        <div className="h-160 w-66">
          <Sidebar
            activeHref="/home"
            recent={[
              { id: "demo", title: "Measuring Social Impact: A Practical Guide" },
            ]}
          />
        </div>
      </Block>

      <Block title="Three-panel layout">
        <div className="h-120 overflow-hidden rounded-18 border border-stroke-soft-200">
          <ThreePanelLayout
            sidebar={
              <Sidebar
                activeHref="/home"
                recent={[
                  {
                    id: "demo",
                    title: "Measuring Social Impact: A Practical Guide",
                  },
                ]}
              />
            }
            main={
              <div className="flex flex-col gap-4 p-6" data-pane="document">
                <p className="text-page-title font-display text-text-strong-950">
                  Measuring Social Impact
                </p>
                {Array.from({ length: 18 }, (_, i) => (
                  <p key={i} className="text-body text-text-sub-600">
                    Page {i + 1}. Impact measurement is how you prove the change
                    you claim is real. It is not activity reporting — counting
                    the workshops you ran says nothing about whether anyone&rsquo;s
                    situation improved.
                  </p>
                ))}
              </div>
            }
            panel={
              <div className="flex flex-col gap-4 p-6" data-pane="summary">
                <p className="text-ui-label text-text-strong-950">
                  History · Document
                </p>
                {Array.from({ length: 12 }, (_, i) => (
                  <p key={i} className="text-small text-text-sub-600">
                    Section {i + 1}. Everything made from this document. Making a
                    new one replaces the last.
                  </p>
                ))}
              </div>
            }
          />
        </div>
      </Block>

      <Block title="Dark-mode traps">
        <div className="flex flex-col gap-4">
          <div className="rounded-14 bg-orange-50 p-4">
            <p className="text-ui-label text-text-strong-950">
              Trap 1 — orange/50 with text/strong-950 on it
            </p>
            <p className="mt-1 text-small text-text-sub-600">
              orange/50 does not invert. In dark this is near-white text on a
              near-white tint. Use the Notice above instead.
            </p>
          </div>

          <div className="rounded-14 border border-stroke-soft-200 bg-bg-white-0 p-4">
            <p className="text-ui-label text-text-strong-950">
              Trap 2 — fixed at the root
            </p>
            <p className="mt-1 text-small text-text-sub-600">
              bg/white-0 was pure #000000 in dark, which put the card below
              its own page at #101010 — darker than what it sits on, so it read
              as a hole. It is #18181b now, so the order runs page, card,
              raised.
            </p>
          </div>

          <div className="rounded-14 bg-state-error-lighter p-4">
            <p className="text-ui-label text-text-strong-950">
              Trap 3 — state/error/lighter as a notice ground
            </p>
            <p className="mt-1 text-small text-text-sub-600">
              A gentle tint in light becomes full-strength #fb3748 in dark. This
              is what the &ldquo;Only 40 of 192 pages loaded&rdquo; panel sits
              on.
            </p>
          </div>

          <div className="rounded-14 bg-surface-inverse p-4">
            <p className="text-ui-label text-surface-inverse-text">
              Trap 4 — ink used as a surface
            </p>
            <p className="mt-1 text-small text-surface-inverse-text">
              The toast ground used to be text/strong-950, an ink token, which
              inverted to white in dark. It is bg/strong-950 now. This block is
              the source-card Open button, the last surface still on
              --surface-inverse.
            </p>
          </div>
        </div>
      </Block>

      <Block title="Icons">
        <div className="flex flex-wrap gap-4 text-text-sub-600">
          {(
            [
              "home",
              "archive",
              "arrow-down-double",
              "more-vertical",
              "file-02",
              "calendar-03",
              "play-list",
              "cloud-upload",
              "mic-02",
              "link-05",
            ] as const
          ).map((name) => (
            <div key={name} className="flex w-24 flex-col items-center gap-2">
              <Icon name={name} className="size-6" />
              <span className="text-caption text-text-sub-600">{name}</span>
            </div>
          ))}
        </div>
      </Block>

      <Block title="Connection lost — in place of a working message">
        {/* Shown instead of "Writing the summary...", the quiz's and the deck's generating screens, the upload's working screen and the
            audio reader's "still writing this down" when the row they wait on cannot be read. Nothing here is new: the Notice, the
            secondary Button and the reset flow's own sentence. Same frame as the screens it replaces. */}
        <div className="flex flex-wrap gap-4">
          {[
            { name: "quiz or flashcards, in place of generating", node: <ConnectionLost /> },
            { name: "summary, in place of the spinner", node: <ConnectionLost /> },
            // 22 Nov 2026: the watcher knows more than "the connection is down", so a screen says which (lib/lost.ts).
            { name: "a row that is gone: the summary", node: <ConnectionLost reason="gone" thing="summary" back="library" /> },
            { name: "a row that is gone: the quiz", node: <ConnectionLost reason="gone" thing="quiz" back="library" /> },
            { name: "a row that is gone: flashcards (plural)", node: <ConnectionLost reason="gone" thing="flashcards" plural back="library" /> },
            { name: "a row that is gone: audio (the source's own word)", node: <ConnectionLost reason="gone" thing="audio" back="library" /> },
            { name: "a row that is gone: the upload screen (sits under Home)", node: <ConnectionLost reason="gone" thing="document" back="home" /> },
            { name: "the session ended", node: <ConnectionLost reason="session" thing="summary" back="library" /> },
          ].map((s) => (
            <div key={s.name} className="flex w-114 max-w-full flex-col rounded-14 border border-stroke-soft-200 bg-bg-white-0 p-5">
              <p className="mb-3 text-micro-label uppercase tracking-wide text-text-sub-600">{s.name}</p>
              {s.node}
            </div>
          ))}
        </div>
      </Block>

      <Block title="Upload failures — one screen for every cause, and the too-large line">
        {/* "Upload failed — retry" (5624:6828 / 5644:10987) and "Inline error — file too large" (5626:7058 / 5644:11372), built 22 Nov 2026.
            Every upload failure that is not "too large" lands on the one screen, and which words it shows is a function of the CAUSE
            (lib/upload-failure.ts); the raw error never reaches it. Each cause is shown in a box the height of the app's panel. */}
        <div className="flex flex-wrap gap-4">
          {(
            [
              { name: "the connection dropped (frame; no 'at 62%': there is no progress)", failure: { cause: "connection" } },
              { name: "storage refused it (400)", failure: { cause: "refused" } },
              { name: "the file is up, the job did not start", failure: { cause: "not_started" } },
              { name: "the file moved", failure: { cause: "unreadable" } },
              { name: "our side / anything else", failure: { cause: "other" } },
              { name: "signed out (401, 403, 'Not signed in.')", failure: { cause: "signed_out" } },
              { name: "the job failed with one of our sentences", failure: { cause: "known", sentence: "This audio is longer than two hours. Try a shorter one." } },
            ] as const
          ).map((f) => (
            <div key={f.name} className="flex w-176 max-w-full flex-col rounded-14 border border-stroke-soft-200 bg-bg-white-0">
              <p className="px-5 pt-4 text-micro-label uppercase tracking-wide text-text-sub-600">{f.name}</p>
              <div data-upload-failure-sample className="flex min-h-96 flex-col">
                <UploadFailed failure={f.failure} signInHref="/login?next=%2Fupload&session=ended" />
              </div>
            </div>
          ))}
          <div className="flex w-176 max-w-full flex-col rounded-14 border border-stroke-soft-200 bg-bg-white-0 p-5">
            <p className="mb-3 text-micro-label uppercase tracking-wide text-text-sub-600">too large: a red line under the picker, not a screen</p>
            <div className="flex flex-col items-center gap-2 py-6" data-upload-failure-sample>
              <h2 className="text-cal-md font-display text-text-strong-950 sm:text-cal-2xl">Drag and drop your document</h2>
              <p className="text-center text-ui-label text-text-sub-600 sm:text-body">PDF, DOCX or TXT. Up to 20MB, or 5MB for text.</p>
              <div className="mt-1 flex w-full max-w-150 justify-center">
                <InlineError>{tooLargeMessage("impact-report.pdf", 78 * 1024 * 1024, 50 * 1024 * 1024)}</InlineError>
              </div>
              <Button variant="primary" className="mt-3">Browse files</Button>
            </div>
          </div>
          <div className="flex w-176 max-w-full flex-col rounded-14 border border-stroke-soft-200 bg-bg-white-0 p-5">
            <p className="mb-3 text-micro-label uppercase tracking-wide text-text-sub-600">too large: a long name on a phone-wide box</p>
            <div className="flex flex-col items-center gap-2 py-6" data-upload-failure-sample>
              <div className="flex w-full max-w-90 justify-center">
                <InlineError>{tooLargeMessage("quarterly-impact-measurement-framework-final-v7-reviewed.docx", 31 * 1024 * 1024, 20 * 1024 * 1024)}</InlineError>
              </div>
            </div>
          </div>
        </div>
      </Block>

      <Block title="Stuck sources — the label in the lists, and the screen when one is opened">
        {/* 23 Nov 2026 (Sam). `pending` past two minutes: nothing is hidden, the row says "Didn't finish" in the neutral chip, and opening it asks Storage
            whether the file is there (lib/source-file.ts). File up: the not_started screen. File not there: "never arrived", one button. */}
        <div className="flex flex-col gap-4" data-stuck-sample>
          <LibraryRow source={{ id: "s1", kind: "document", title: "Impact measurement — field guide", size_bytes: 4_200_000, created_at: "2026-11-23T09:00:00Z", activities: [], stuck: true }} />
          <LibraryRow source={{ id: "s3", kind: "document", title: "Impact measurement — field guide", size_bytes: 4_200_000, created_at: "2026-11-23T09:00:00Z", activities: [], failed: true }} />
          <LibraryRow source={{ id: "s2", kind: "document", title: "Impact measurement — field guide", size_bytes: 4_200_000, created_at: "2026-11-23T09:00:00Z", activities: [{ kind: "summary" }] }} />
          <div className="max-w-xs">
            <SourceCard kind="document" name="Impact measurement — field guide" size="4.2 MB" date="Monday" stuck />
            <div className="mt-4"><SourceCard kind="document" name="Impact measurement — field guide" size="4.2 MB" date="Monday" failed /></div>
          </div>
        </div>
        <div className="mt-6 flex flex-wrap gap-4">
          {(
            [
              { name: "stuck, the file is up", failure: { cause: "not_started" } },
              { name: "stuck, the file never arrived", failure: { cause: "never_arrived" } },
              { name: "stuck LINK (no file: a heading and Try again, no body)", failure: { cause: "link_not_started" } },
              { name: "a document whose extraction went silent (processing, past four minutes)", failure: { cause: "stopped" } },
              { name: "stuck, the check itself failed", failure: { cause: "other" } },
            ] as const
          ).map((f) => (
            <div key={f.name} className="flex w-full max-w-xl flex-col gap-2">
              <p className="text-caption text-text-sub-600">{f.name}</p>
              <div data-stuck-screen={f.failure.cause} className="flex min-h-96 flex-col rounded-18 bg-bg-white-0">
                <UploadFailed failure={f.failure} />
              </div>
            </div>
          ))}
        </div>
      </Block>

      <Block title="Document — loading, half loaded and failed">
        {/* 23 Nov 2026 (Sam; frame "Document — half loaded", 5624:8520 / 5644:12806). Static previews of each state; the live view is /styleguide/pdf?url=.
            The notice follows the other inline errors (neutral ground, error on the border and mark, text-weight red), not the frame's tinted red. */}
        <div className="flex max-w-3xl flex-col gap-5" data-pdf-states>
          <div className="flex flex-col gap-2">
            <p className="text-caption text-text-sub-600">while it loads (no words)</p>
            <PdfSkeleton />
          </div>
          <div className="flex flex-col gap-2" data-pdf-partial>
            <p className="text-caption text-text-sub-600">half loaded, the connection dropped (the frame)</p>
            <PdfLoadNotice title={partialTitle(40, 192)} body={partialBody(true)} action={PDF_LOAD_COPY.loadRest} />
          </div>
          <div className="flex flex-col gap-2">
            <p className="text-caption text-text-sub-600">half loaded, another cause (the cause is not claimed)</p>
            <PdfLoadNotice title={partialTitle(7, 192)} body={partialBody(false)} action={PDF_LOAD_COPY.loadRest} />
          </div>
          <div className="flex flex-col gap-2" data-pdf-failed>
            <p className="text-caption text-text-sub-600">nothing loaded (heading and Try again, no body)</p>
            <PdfLoadNotice title={PDF_LOAD_COPY.failedTitle} action={PDF_LOAD_COPY.tryAgain} />
          </div>
        </div>
      </Block>

      <Block title="Offline banner — the pill, and beside a screen that already says it">
        {/* "Offline — dashboard banner" (5624:8194 / 5644:12408). In the app it is a row under the page (top of the content below xl),
            never an overlay; the connection logic decides when it shows (lib/connection-state.ts). Here it is the pill alone, and
            the one combination that is reported rather than decided: offline while a screen shows "We couldn't reach the server". */}
        <div className="flex flex-col gap-4">
          <div className="flex justify-center">
            <OfflinePill />
          </div>
          <div className="flex w-114 max-w-full flex-col gap-2 rounded-14 border border-stroke-soft-200 bg-bg-white-0 p-5">
            <p className="text-micro-label uppercase tracking-wide text-text-sub-600">both at once</p>
            <ConnectionLost />
            <div className="flex justify-center pt-1">
              <OfflinePill />
            </div>
          </div>
        </div>
      </Block>
    </div>
  );
}


const TAKE_Q = (n: number, over: Partial<QuizTakeData["questions"][number]> = {}): QuizTakeData["questions"][number] => ({
  id: `q${n}`,
  position: n,
  kind: "multiple_choice",
  stem: "What is the difference between an output and an outcome?",
  options: [
    { id: "a", text: "An output is what changes for people" },
    { id: "b", text: "An outcome is what changes for people" },
    { id: "c", text: "They mean the same thing" },
  ],
  correctOption: "b",
  explanation: "An outcome is the change for the people you serve, not the thing you produced.",
  evidence: [
    { text: "An output is what you produce \u2014 500 people trained.\n  An outcome is what changes for them.", match: "whitespace" },
  ],
  page: 3,
  ...over,
});
const TAKE: QuizTakeData = {
  runId: "r",
  activityId: "a",
  title: "Impact measurement basics",
  questions: [1, 2, 3, 4, 5, 6, 7].map((n) => TAKE_Q(n)),
  attempt: null,
  finished: null,
};
const takeState = (answers: [number, string][], index: number, phase: TakeState["phase"] = "taking", review: number | null = null): TakeState => ({
  attemptId: "att",
  answers: answers.map(([n, chosen]) => ({ questionId: `q${n}`, chosen })),
  index,
  phase,
  review,
});
const QUIZ_TAKE_FIXTURES = [
  { name: "question", node: <QuizTaking take={TAKE} state={takeState([[1, "b"], [2, "b"], [3, "b"]], 3)} finishedAt={null} /> },
  { name: "correct (streak 3)", node: <QuizTaking take={TAKE} state={takeState([[1, "b"], [2, "b"], [3, "b"]], 2)} finishedAt={null} /> },
  { name: "wrong (streak broken)", node: <QuizTaking take={TAKE} state={takeState([[1, "b"], [2, "b"], [3, "b"], [4, "a"]], 3)} finishedAt={null} /> },
  {
    name: "three evidence sentences",
    node: (
      <QuizTaking
        take={{ ...TAKE, questions: [TAKE_Q(1, { evidence: [
          { text: "113 screens, each theme", match: "exact" },
          { text: "2 themes, one token set", match: "exact" },
          { text: "226 screens in total", match: "exact" },
        ] }), ...TAKE.questions.slice(1)] }}
        state={takeState([[1, "a"]], 0)}
        finishedAt={null}
      />
    ),
  },
  { name: "results", node: <QuizTaking take={TAKE} state={takeState([[1, "b"], [2, "a"], [3, "b"], [4, "b"], [5, "b"], [6, "a"], [7, "b"]], 6, "results")} finishedAt={new Date(LIBRARY_FIXTURE_NOW - 60_000).toISOString()} /> },
  { name: "reviewing question 4 (wrong)", node: <QuizTaking take={TAKE} state={takeState([[1, "b"], [2, "a"], [3, "b"], [4, "a"], [5, "b"], [6, "a"], [7, "b"]], 6, "results", 3)} finishedAt={null} /> },
  {
    name: "after a failed replacement",
    node: (
      <div className="flex min-h-0 flex-1 flex-col gap-3">
        <Notice title={QUIZ_REPLACE_FAILED_COPY.note}>
          <div className="pt-2">
            <Button variant="secondary">{QUIZ_REPLACE_FAILED_COPY.retry}</Button>
          </div>
        </Notice>
        <QuizTaking take={TAKE} state={takeState([[1, "b"], [2, "a"], [3, "b"], [4, "b"], [5, "b"], [6, "a"], [7, "b"]], 6, "results")} finishedAt={new Date(LIBRARY_FIXTURE_NOW - 3600_000).toISOString()} />
      </div>
    ),
  },
  { name: "couldn't save", node: <QuizSaveFailed busy={false} /> },
  { name: "open attempt", node: <QuizAttemptInProgress answered={4} busy={false} /> },
];


const HIST_NOW = LIBRARY_FIXTURE_NOW - 4 * 3600_000;
const SUMMARY_NONE = {
  status: "none" as const, errorCode: null, errorMessage: null, overview: "", sections: [],
  updatedAt: null, progressDone: 0, progressTotal: 0, phase: null, phasePages: [],
};
const SUMMARY_READY = { ...SUMMARY_NONE, status: "ready" as const, updatedAt: new Date(HIST_NOW).toISOString() };
const QUIZ_ROW = { status: "ready" as const, errorCode: null, updatedAt: new Date(HIST_NOW).toISOString(), progressDone: 10, progressTotal: 10, liveRunId: "x" };
const CARDS_ROW = { status: "ready" as const, errorCode: null, updatedAt: new Date(HIST_NOW).toISOString(), progressDone: 10, progressTotal: 10, liveRunId: "x" };

const PANEL_FRAMES: {
  name: string;
  view: PanelView;
  selected: Activity | null;
  made?: Activity[];
  node: React.ReactNode;
}[] = [
  { name: "01 welcome", view: "welcome", selected: null, node: <WelcomePanel /> },
  {
    name: "quiz home, a quiz exists",
    view: "quiz",
    selected: "quiz",
    node: (
      <GetStarted
        art={QUIZ_ART}
        heading={QUIZ_START_COPY.heading}
        subtitle={QUIZ_START_COPY.subtitle}
        cta={QUIZ_START_COPY.getStarted}
        history={<ToolHistoryCard feature="quiz" title={QUIZ_START_COPY.historyTitle} subtitle={QUIZ_START_COPY.historySubtitle} />}
      />
    ),
  },
  {
    name: "flashcards home, a deck exists",
    view: "flashcards",
    selected: "flashcards",
    node: (
      <GetStarted
        art={FLASHCARDS_ART}
        heading={FLASHCARD_SETUP_COPY.heading}
        subtitle={FLASHCARD_SETUP_COPY.subtitle}
        cta={FLASHCARD_SETUP_COPY.getStarted}
      />
    ),
  },
  {
    name: "summary home, no summary",
    view: "summary-home",
    selected: "summary",
    node: (
      <GetStarted
        art={SUMMARY_ART}
        heading="Generate Summary"
        subtitle="A summary of this document, with every point linked back to the page it came from."
        cta="Get Started"
      />
    ),
  },
  {
    name: "summary home, a summary exists",
    view: "summary-home",
    selected: "summary",
    node: (
      <GetStarted
        art={SUMMARY_ART}
        heading="Generate Summary"
        subtitle="A summary of this document, with every point linked back to the page it came from."
        cta="Get Started"
        history={<ToolHistoryCard feature="summary" title="Summary History" subtitle="View the summary you made before" />}
      />
    ),
  },
  { name: "history, summary", view: "history", selected: "summary", node: <SourceHistory tool="summary" pageCount={192} state={SUMMARY_READY} quiz={QUIZ_ROW} /> },
  { name: "history, quiz", view: "history", selected: "quiz", node: <SourceHistory tool="quiz" pageCount={192} state={SUMMARY_READY} quiz={QUIZ_ROW} /> },
  { name: "history, flashcards", view: "history", selected: "flashcards", node: <SourceHistory tool="flashcards" pageCount={192} state={SUMMARY_READY} quiz={QUIZ_ROW} flashcards={CARDS_ROW} /> },
  { name: "history, nothing yet", view: "history", selected: "flashcards", node: <SourceHistory tool="flashcards" pageCount={192} state={SUMMARY_NONE} /> },
];


const DECK = { inDeck: 10, dueToday: 6, newCount: 4, learningCount: 4, knownCount: 2, dueTomorrow: 3, nextDueDate: "2026-10-09", nextDueCount: 6, oldestOverdueDays: 0 };
const DECK_FRAMES: { name: string; node: React.ReactNode }[] = [
  {
    name: "02 first time, no deck",
    node: (
      <GetStarted
        art={FLASHCARDS_ART}
        heading={DECK_COPY.firstTitle}
        subtitle={DECK_COPY.firstBody}
        cta={DECK_COPY.firstCta}
      />
    ),
  },
  { name: "05 deck ready, never studied", node: <FlashcardDeckHome summary={{ ...DECK, dueToday: 10, newCount: 10, learningCount: 0, knownCount: 0 }} hasSessions={false} today="2026-10-08" /> },
  { name: "10 cards due", node: <FlashcardDeckHome summary={DECK} hasSessions today="2026-10-08" /> },
  { name: "10 waiting (oldest 3+ days over)", node: <FlashcardDeckHome summary={{ ...DECK, oldestOverdueDays: 4 }} hasSessions today="2026-10-08" /> },
  { name: "10 forty due today, none waiting", node: <FlashcardDeckHome summary={{ ...DECK, inDeck: 40, dueToday: 40, newCount: 0, learningCount: 30, knownCount: 10 }} hasSessions today="2026-10-08" /> },
  { name: "11 all caught up (tomorrow)", node: <FlashcardDeckHome summary={{ ...DECK, dueToday: 0, newCount: 0, learningCount: 6, knownCount: 4 }} hasSessions today="2026-10-08" /> },
  { name: "11 caught up, next on a weekday", node: <FlashcardDeckHome summary={{ ...DECK, dueToday: 0, newCount: 0, nextDueDate: "2026-10-11", nextDueCount: 3 }} hasSessions today="2026-10-08" /> },
  { name: "11b caught up, next in 9 days (the near edge of far)", node: <FlashcardDeckHome summary={{ ...DECK, dueToday: 0, newCount: 0, nextDueDate: "2026-10-17", nextDueCount: 2 }} hasSessions today="2026-10-08" /> },
  { name: "11b all caught up (three weeks)", node: <FlashcardDeckHome summary={{ ...DECK, dueToday: 0, newCount: 0, nextDueDate: "2026-10-29", nextDueCount: 6 }} hasSessions today="2026-10-08" /> },
  { name: "11 caught up, nothing coming", node: <FlashcardDeckHome summary={{ ...DECK, dueToday: 0, newCount: 0, nextDueDate: null, nextDueCount: 0 }} hasSessions today="2026-10-08" /> },
  { name: "waiting on the last card (mine)", node: <FlashcardWaiting owed={1} count={1} secondsUntilNext={42} /> },
  { name: "waiting on two cards (mine)", node: <FlashcardWaiting owed={2} count={2} secondsUntilNext={75} /> },
];


const FIXED_NOW = Date.parse("2026-10-08T12:00:00Z");
const REVIEW_CARD = {
  id: "c1", position: 1, reps: 0, isNew: true, page: 1,
  question: "What is the difference between an output and an outcome?",
  answer: "An output is what you produce; an outcome is what changes for the people you produced it for.",
  explanation: "An output counts what was delivered; an outcome measures whether anyone\u2019s situation improved.",
  evidence: [{ text: "500 people trained is an output. 340 of them still using\nthe skill six months later is an outcome." }],
};
const REVIEW_FRAMES: { name: string; node: React.ReactNode }[] = [
  { name: "06 card front", node: <FlashcardReview owed={10} card={REVIEW_CARD} revealed={false} returning={false} explanationShown /> },
  { name: "07 card back", node: <FlashcardReview owed={10} card={REVIEW_CARD} revealed returning={false} explanationShown /> },
  { name: "07 explanation hidden", node: <FlashcardReview owed={10} card={REVIEW_CARD} revealed returning={false} explanationShown={false} /> },
  { name: "08 card comes back", node: <FlashcardReview owed={2} card={REVIEW_CARD} revealed={false} returning explanationShown /> },
  {
    name: "09 session done",
    node: (
      <FlashcardDone
        reviewed={10} cameBack={2} dueTomorrow={6} inDeck={10} now={FIXED_NOW} tz="UTC"
        cards={[
          { id: "a", position: 1, question: "What is the difference between an output and an outcome?", outcome: { kind: "cleared" } },
          { id: "b", position: 2, question: "What is impact, as distinct from an outcome?", outcome: { kind: "later", days: 1 } },
          { id: "c", position: 3, question: "Why is \u201c1,200 books distributed\u201d a weak headline number?", outcome: { kind: "later", days: 2 } },
          { id: "d", position: 4, question: "What does the counterfactual deduction account for?", outcome: { kind: "cleared" } },
        ]}
      />
    ),
  },
  {
    name: "09b session done, later than tomorrow",
    node: (
      <FlashcardDone
        reviewed={10} cameBack={2} dueTomorrow={0} inDeck={10}
        now={FIXED_NOW} tz="UTC"
        later={{ count: 6, when: "on Friday", tileLabel: "Due Friday" }}
        cards={[
          { id: "a", position: 1, question: "What is the difference between an output and an outcome?", outcome: { kind: "cleared" } },
          { id: "b", position: 2, question: "What is impact, as distinct from an outcome?", outcome: { kind: "later", days: 2 } },
          { id: "c", position: 3, question: "Why is \u201c1,200 books distributed\u201d a weak headline number?", outcome: { kind: "later", days: 2 } },
        ]}
      />
    ),
  },
  {
    name: "12 all cards",
    node: (
      <FlashcardAllCards
        now={FIXED_NOW} tz="UTC"
        cards={[
          { id: "a", position: 1, question: REVIEW_CARD.question, answer: REVIEW_CARD.answer, explanation: "500 people trained is an output. 340 of them still using the skill six months later is an outcome.", page: 1, dueAt: "2026-10-08T08:00:00Z", lastRating: "got_it" },
          { id: "b", position: 2, question: "What is impact, as distinct from an outcome?", answer: "Impact is the share of an outcome you can reasonably claim.", explanation: "", page: 1, dueAt: "2026-10-10T08:00:00Z", lastRating: "bring_back" },
          { id: "c", position: 3, question: "Why is \u201c1,200 books distributed\u201d a weak headline number?", answer: "It is an output.", explanation: "", page: 2, dueAt: null, lastRating: null },
          { id: "d", position: 4, question: "A cleared card with nothing waiting shows no badge.", answer: "Right.", explanation: "", page: 3, dueAt: "2026-10-13T08:00:00Z", lastRating: "got_it" },
        ]}
      />
    ),
  },
  {
    // On the reader's own clock, with dates relative to the moment of rendering, so a browser
    // test can move the clock past midnight and watch the badges move by a day.
    name: "12 all cards (live clock)",
    node: (
      <FlashcardAllCardsLive
        cards={[
          { id: "l1", position: 1, question: "Sent to two days", answer: "a", explanation: "", page: 1, dueAt: new Date(Date.now() + 2 * 86_400_000).toISOString(), lastRating: "bring_back" },
          { id: "l2", position: 2, question: "Sent a week and a day out", answer: "a", explanation: "", page: 1, dueAt: new Date(Date.now() + 8 * 86_400_000).toISOString(), lastRating: "bring_back" },
          { id: "l3", position: 3, question: "Held for ten minutes", answer: "a", explanation: "", page: 1, dueAt: new Date(Date.now() + 10 * 60_000).toISOString(), lastRating: "bring_back" },
          { id: "l4", position: 4, question: "Cleared, due in three days", answer: "a", explanation: "", page: 1, dueAt: new Date(Date.now() + 3 * 86_400_000).toISOString(), lastRating: "got_it" },
        ]}
      />
    ),
  },
];

/** A stand-in for a thumbnail: a 16:10 frame drawn as an inline SVG, because the real one is a signed URL for a real source. */
const VIDEO_POSTER =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fa5d19"/><stop offset="1" stop-color="#2a5bd7"/></linearGradient></defs><rect width="640" height="360" fill="url(#g)"/><text x="40" y="200" font-family="sans-serif" font-size="44" fill="#fff">Impact measurement</text></svg>',
  );

export default function StyleGuidePage() {
  return (
    <div className="min-h-full bg-bg-soft-200">
      <header className="border-b border-stroke-sub-300 bg-bg-white-0 px-8 py-6">
        <h1 className="text-page-title font-display text-text-strong-950">
          Grasp — design system
        </h1>
        <p className="mt-2 text-body text-text-sub-600">
          Phase 0. Every component, light on the left and dark on the right.
        </p>

      </header>

      {/* Each column pins its own theme: `light` is what keeps this one light
          once the app theme puts `dark` on <html> above it. Both carry the
          page ground so neither shows through to the other's. */}
      <div className="grid grid-cols-1 xl:grid-cols-2">
        <div className="light bg-bg-soft-200">
          <p className="bg-bg-white-0 px-8 pt-6 text-micro-label uppercase tracking-wide text-text-sub-600">
            Light
          </p>
          <Gallery />
        </div>
        <div className="dark bg-bg-soft-200">
          <p className="bg-bg-white-0 px-8 pt-6 text-micro-label uppercase tracking-wide text-text-sub-600">
            Dark
          </p>
          <Gallery />
        </div>
      </div>
    </div>
  );
}
