"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Button } from "./Button";
import { Notice } from "./Notice";
import { useUnitWords } from "./SourceUnit";
import { Select } from "./Select";
import type { MediaNoun } from "@/lib/source-noun";
import {
  DEFAULT_LEVEL,
  DEFAULT_TYPE,
  LEVEL_OPTIONS,
  quizSubtitle,
  setupCopy,
  TYPE_OPTIONS,
  capacityLine,
  type LevelChoice,
  type QuestionTypeChoice,
  type QuizForm,
} from "@/lib/quiz-setup";
import {
  canGenerate,
  capacityBlocksGeneration,
  countOptions,
  hasPart,
  reconcileCount,
  type CapacityResult,
  type CapacityState,
  type GenerationScope,
  type TopicOption,
} from "@/lib/generation-setup";

/**
 * The quiz setup form, from "Document - Quiz form - empty" (380:13884), headed
 * "Generate Quiz" (the "AI" is dropped, 6 Oct 2026), with Generate under the last field
 * as drawn and not pinned to the foot. Labels Question type / Question level, and the subtitle
 * "Questions written from this document, each one showing the page it came from." **There is no Title
 * field** (Sam, 10 Oct 2026): a quiz is named after its scope and the date, like a deck.
 *
 * **The capacity call comes first and Generate waits for it.** The count field
 * offers 5, 10, 15 and 20 and disables the ones the document's text cannot
 * support, so the server's 422 is never sent from here. It is asked once on
 * arrival and again whenever Topics changes, because a section holds fewer
 * questions than the document. A reply that arrives after a newer question was
 * asked is discarded — a slow answer for the old topic must not decide the count
 * for the new one.
 *
 * **Topics defaults to this document**, never to a list of documents: a quiz is
 * an activity of one source.
 *
 * It does not start anything on its own. `onGenerate` is the caller's, which is
 * how the style guide can render the form without a server, and how the panel
 * decides what happens once a run is accepted.
 */
export function QuizSetup({
  topics,
  replaces,
  media = null,
  loadCapacity,
  onGenerate,
}: {
  topics: TopicOption[];
  /** Timed media's setup says its own noun and "moment", never "document" or "page", and offers what a short file can carry. */
  media?: MediaNoun | null;
  /** A quiz already exists, so generating replaces it. Said before, not after. */
  replaces: boolean;
  loadCapacity: (scope: GenerationScope) => Promise<CapacityResult>;
  onGenerate: (
    form: QuizForm & { count: number; scope: GenerationScope },
  ) => Promise<{ ok: true } | { ok: false; message: string }>;
}) {
  const ids = {
    topic: useId(),
    count: useId(),
    type: useId(),
  };

  const w = useUnitWords();
  const [topicId, setTopicId] = useState(topics[0]?.id ?? "document");
  const [count, setCount] = useState<number | null>(5);
  const [questionType, setQuestionType] = useState<QuestionTypeChoice>(DEFAULT_TYPE);
  const [level, setLevel] = useState<LevelChoice>(DEFAULT_LEVEL);

  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const topic = topics.find((t) => t.id === topicId) ?? topics[0];
  /** The source has a part picked: the form says "that part", and the picker names the stretch. */
  const part = hasPart(topics);

  // The answer is stored WITH the question it answered. "Loading" is then not a
  // flag that something sets and something else must remember to clear: it is
  // simply that the stored answer belongs to a different question than the one
  // being asked now. Only the newest question may answer — two can be in flight
  // when the reader changes topic quickly, and they do not finish in order.
  // A different PART of the source carries a different number of questions, so the capacity is asked again when the part changes,
  // exactly as when the topic does (10 Nov 2026).
  const asked = `${topic.id}:${topic.rangeKey ?? ""}:${attempt}`;
  const [answer, setAnswer] = useState<{ asked: string; result: CapacityResult } | null>(null);
  const loadRef = useRef(loadCapacity);
  useEffect(() => {
    loadRef.current = loadCapacity;
  });

  const capacity: CapacityState =
    answer && answer.asked === asked
      ? answer.result.ok
        ? { status: "ready", capacity: answer.result.capacity }
        : { status: "failed" }
      : { status: "loading" };

  useEffect(() => {
    // Cleanup marks this question stale the moment a newer one is asked, so a
    // slow answer for the old topic cannot decide the count for the new one.
    let stale = false;
    loadRef
      .current(topic.scope)
      .catch((): CapacityResult => ({ ok: false, error: "threw" }))
      .then((result) => {
        if (stale) return;
        setAnswer({ asked, result });
        if (result.ok) setCount((c) => reconcileCount(c ?? 5, result.capacity, media !== null));
      });
    return () => {
      stale = true;
    };
  }, [asked, topic.scope, media]);

  const form: QuizForm = { topicId, count, questionType, level };
  const ready = capacity.status === "ready";
  const options = ready ? countOptions(capacity.capacity, media !== null) : [];
  const line = ready ? capacityLine(capacity.capacity, media, part) : null;
  const live = canGenerate(form, capacity, busy, media !== null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!live || count === null) return;
    setBusy(true);
    setMessage(null);
    const result = await onGenerate({ ...form, count, scope: topic.scope });
    setBusy(false);
    if (!result.ok) setMessage(result.message);
  }

  return (
    <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto" noValidate>
      <div className="flex flex-col gap-2">
        <h3 className="text-cal-2xl text-text-strong-950">Generate Quiz</h3>
        <p className="text-body text-text-sub-600">
          {w(quizSubtitle(media, part))}
        </p>
      </div>

      <div className="flex flex-col gap-3">
        <Field id={ids.topic} label="Topics">
          <Select
            id={ids.topic}
            value={topicId}
            onChange={(e) => setTopicId(e.target.value)}
          >
            {topics.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
              </option>
            ))}
          </Select>
        </Field>

        <Field id={ids.count} label="How Many Questions?">
          <Select
            id={ids.count}
            value={count ?? ""}
            disabled={!ready}
            onChange={(e) => setCount(Number(e.target.value))}
            helper={line ?? undefined}
            helperError={ready && capacityBlocksGeneration(capacity.capacity, media !== null)}
          >
            {count === null ? <option value="" /> : null}
            {(ready ? options : [{ value: count ?? 5, disabled: false }]).map((o) => (
              <option key={o.value} value={o.value} disabled={o.disabled}>
                {o.value} {o.value === 1 ? "Question" : "Questions"}
              </option>
            ))}
          </Select>
          {capacity.status === "failed" ? (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <p role="alert" className="text-small text-state-error-text">
                {setupCopy(media, part).capacityFailed}
              </p>
              <button
                type="button"
                onClick={() => setAttempt((n) => n + 1)}
                className="text-small text-text-strong-950 underline underline-offset-2"
              >
                Try again
              </button>
            </div>
          ) : null}
        </Field>

        <Field id={ids.type} label="Question type">
          <Select
            id={ids.type}
            value={questionType}
            onChange={(e) => setQuestionType(e.target.value as QuestionTypeChoice)}
          >
            {TYPE_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </Select>
        </Field>

        <fieldset className="flex min-w-0 flex-col gap-2.5">
          <legend className="mb-2.5 text-ui-label text-text-strong-950">
            Question level
            <Asterisk />
          </legend>
          <div className="flex flex-wrap justify-between gap-2.5">
            {LEVEL_OPTIONS.map((o) => (
              <label
                key={o.value}
                className="flex cursor-pointer items-center gap-2 rounded-12 bg-bg-weak-50 py-2.5 ps-3 pe-2.5 text-body text-text-strong-950 transition-colors hover:bg-bg-soft-200 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-orange-500"
              >
                {o.label}
                <input
                  type="radio"
                  name="quiz-level"
                  value={o.value}
                  checked={level === o.value}
                  onChange={() => setLevel(o.value)}
                  className="peer sr-only"
                />
                <span
                  aria-hidden="true"
                  className="flex size-5 shrink-0 items-center justify-center rounded-full border-2 border-stroke-soft-200 bg-bg-white-0 peer-checked:border-orange-500 peer-checked:after:size-2.5 peer-checked:after:rounded-full peer-checked:after:bg-orange-500"
                />
              </label>
            ))}
          </div>
        </fieldset>
      </div>

      <div className="flex flex-col gap-3 pt-5">
        {replaces ? <Notice title={setupCopy(media, part).replaces} /> : null}
        {message ? (
          <p role="alert" className="text-small text-state-error-text">
            {message}
          </p>
        ) : null}
        <Button type="submit" disabled={!live} className="w-full">
          Generate Quiz
        </Button>
      </div>
    </form>
  );
}

function Asterisk() {
  return (
    <span aria-hidden="true" className="ms-0.5 text-state-error-base">
      *
    </span>
  );
}

/** A label above a control. The asterisk is `state/error/base`, as in the auth forms. */
function Field({
  id,
  label,
  children,
}: {
  id: string;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2.5">
      <label htmlFor={id} className="text-ui-label text-text-strong-950">
        {label}
        <Asterisk />
      </label>
      {children}
    </div>
  );
}
