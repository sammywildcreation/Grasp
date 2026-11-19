"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Button } from "./Button";
import { Notice } from "./Notice";
import { useUnitWords } from "./SourceUnit";
import { Select } from "./Select";
import {
  canGenerateCount,
  capacityBlocksGeneration,
  countOptions,
  hasPart,
  reconcileCount,
  type CapacityResult,
  type CapacityState,
  type TopicOption,
} from "@/lib/generation-setup";
import {
  flashcardCapacityLine,
  flashcardSetupCopy,
  scopeLabel,
  type FlashcardChoice,
} from "@/lib/flashcard-setup";
import type { MediaNoun } from "@/lib/source-noun";

/**
 * The flashcard setup form, from "Generate Flashcards" (380:17637, 380:19701) as
 * redrawn on 6 Oct 2026: Topics, How Many Cards?, and Generate Flashcards under them.
 *
 * It is the quiz form's shape and the quiz's rules (`generation-setup.ts`), with
 * these differences:
 *
 * - **Topics is the only scope picker, and the same list the quiz offers.** There is
 *   no "Generate cards about" and no Title: the deck is named for the reader
 *   (`deckName`), never typed, so every deck is findable in History.
 * - **The count starts unchosen** ("Select"), as drawn, so Generate waits for the
 *   reader to pick one as well as for the capacity call. The counts the text cannot
 *   support are disabled, with the reason once under the field; below the smallest
 *   count they all are, and Generate stays visible and disabled.
 * - **While the start request is in flight the button reads "Starting…".** A button
 *   that is disabled with no word is how a second press happens.
 * - **The button sits under the last field**, as drawn, not pinned to the foot; a
 *   tall form scrolls.
 *
 * It starts nothing on its own: `onGenerate` is the caller's, which is also how the
 * style guide renders it without a server.
 */
export function FlashcardSetup({
  topics,
  replaces,
  media = null,
  loadCapacity,
  onGenerate,
}: {
  topics: TopicOption[];
  /** The source's noun when it is timed media: its setup says that word and offers what a short file can carry. */
  media?: MediaNoun | null;
  /** A deck already exists, so generating replaces it. Said before, not after. */
  replaces: boolean;
  loadCapacity: (scope: FlashcardChoice["scope"]) => Promise<CapacityResult>;
  onGenerate: (choice: FlashcardChoice) => Promise<{ ok: true } | { ok: false; message: string }>;
}) {
  const ids = { topic: useId(), count: useId() };
  /** The source has a part picked: the form says "that part", and the picker names the stretch. */
  const part = hasPart(topics);
  const w = useUnitWords();
  const COPY = flashcardSetupCopy(media, part);

  const [topicId, setTopicId] = useState(topics[0]?.id ?? "document");
  const [count, setCount] = useState<number | null>(null);

  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const topic = topics.find((t) => t.id === topicId) ?? topics[0];
  const scope = topic.scope;

  // The answer is stored WITH the question it answered, as in the quiz form, so
  // "loading" is derived and cannot stick, and a slow answer for an old scope cannot
  // decide the count for the new one.
  // A different PART of the source carries a different number of cards, so the capacity is asked again when the part changes (10 Nov 2026).
  const asked = `${JSON.stringify(scope)}:${topic.rangeKey ?? ""}:${attempt}`;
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
    let stale = false;
    loadRef
      .current(scope)
      .catch((): CapacityResult => ({ ok: false, error: "threw" }))
      .then((result) => {
        if (stale) return;
        setAnswer({ asked, result });
        // A count already chosen that the new scope cannot support falls to the
        // largest that it can; one not yet chosen stays unchosen.
        if (result.ok) setCount((c) => (c === null ? null : reconcileCount(c, result.capacity, media !== null)));
      });
    return () => {
      stale = true;
    };
    // `scope` is covered by `asked`, which is derived from it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asked]);

  const ready = capacity.status === "ready";
  const options = ready ? countOptions(capacity.capacity, media !== null) : [];
  const line = ready ? flashcardCapacityLine(capacity.capacity, media, part) : null;
  const live = canGenerateCount({ count }, capacity, busy, media !== null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!live || count === null) return;
    setBusy(true);
    setMessage(null);
    const result = await onGenerate({ count, scope, scopeLabel: scopeLabel(topic, media) });
    setBusy(false);
    if (!result.ok) setMessage(result.message);
  }

  return (
    <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto" noValidate>
      <div className="flex flex-col gap-2">
        <h3 className="text-cal-2xl text-text-strong-950">{COPY.heading}</h3>
        <p className="text-body text-text-sub-600">{w(COPY.subtitle)}</p>
      </div>

      <div className="flex flex-col gap-3">
        <Field id={ids.topic} label={COPY.topicsLabel} required>
          <Select id={ids.topic} value={topicId} onChange={(e) => setTopicId(e.target.value)}>
            {topics.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
              </option>
            ))}
          </Select>
        </Field>

        <Field id={ids.count} label={COPY.countLabel} required>
          <Select
            id={ids.count}
            value={count ?? ""}
            disabled={!ready}
            onChange={(e) => setCount(Number(e.target.value))}
            helper={line ?? undefined}
            helperError={ready && capacityBlocksGeneration(capacity.capacity, media !== null)}
          >
            <option value="" disabled>
              {COPY.countPlaceholder}
            </option>
            {options.map((o) => (
              <option key={o.value} value={o.value} disabled={o.disabled}>
                {COPY.count(o.value)}
              </option>
            ))}
          </Select>
          {capacity.status === "failed" ? (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <p role="alert" className="text-small text-state-error-text">
                {COPY.capacityFailed}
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
      </div>

      <div className="flex flex-col gap-3 pt-5">
        {replaces ? <Notice title={COPY.replaces} /> : null}
        {message ? (
          <p role="alert" className="text-small text-state-error-text">
            {message}
          </p>
        ) : null}
        <Button type="submit" disabled={!live} className="w-full">
          {busy ? COPY.starting : COPY.generate}
        </Button>
      </div>
    </form>
  );
}

/** A label above a control. The asterisk is `state/error/base`, as in the quiz form. */
function Field({
  id,
  label,
  required = false,
  children,
}: {
  id: string;
  label: string;
  required?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2.5">
      <label htmlFor={id} className="text-ui-label text-text-strong-950">
        {label}
        {required ? (
          <span aria-hidden="true" className="ms-0.5 text-state-error-base">
            *
          </span>
        ) : null}
      </label>
      {children}
    </div>
  );
}
