"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Button } from "./Button";
import { Input } from "./Input";
import { Notice } from "./Notice";
import { Select } from "./Select";
import {
  canGenerate,
  countOptions,
  capacityLine,
  reconcileCount,
  type CapacityResult,
  type CapacityState,
  type TopicOption,
} from "@/lib/generation-setup";
import {
  FLASHCARD_SETUP_COPY as COPY,
  aboutAvailable,
  effectiveScope,
  type FlashcardForm,
} from "@/lib/flashcard-setup";

/**
 * The flashcard setup form, from "Master Memory with Smart Flashcards" (380:17637,
 * 380:19701) as corrected in Figma on 6 Oct 2026: Title (required, first,
 * "Name this deck", never prefilled and never derived), Topics, "Generate cards
 * about", How Many Cards?, and Generate Flashcards pinned at the foot.
 *
 * It is the quiz form's shape and the quiz's rules (`generation-setup.ts`), with
 * these differences:
 *
 * - **"Generate cards about" is a select**, "Whole document" first and selected. Its
 *   other options are the document's own headings, each resolving to the existing
 *   section scope; **it never reaches the generator as text** (`startBody` carries a
 *   scope and nothing else). With no headings it holds only "Whole document" and is
 *   DISABLED, with the reason beneath: never live and ignored.
 * - **The count starts unchosen** ("Select"), as drawn, so Generate waits for the
 *   reader to pick one as well as for the capacity call. The counts the text cannot
 *   support are disabled, with the reason once under the field; below the smallest
 *   count they all are, and Generate stays visible and disabled.
 * - **While the start request is in flight the button reads "Starting…".** A button
 *   that is disabled with no word is how a second press happens.
 *
 * It starts nothing on its own: `onGenerate` is the caller's, which is also how the
 * style guide renders it without a server.
 */
export function FlashcardSetup({
  topics,
  headings,
  replaces,
  loadCapacity,
  onGenerate,
}: {
  topics: TopicOption[];
  headings: TopicOption[];
  /** A deck already exists, so generating replaces it. Said before, not after. */
  replaces: boolean;
  loadCapacity: (scope: FlashcardForm["scope"]) => Promise<CapacityResult>;
  onGenerate: (form: FlashcardForm) => Promise<{ ok: true } | { ok: false; message: string }>;
}) {
  const ids = { title: useId(), topic: useId(), about: useId(), count: useId() };

  const [title, setTitle] = useState("");
  const [topicId, setTopicId] = useState(topics[0]?.id ?? "document");
  const [aboutId, setAboutId] = useState(headings[0]?.id ?? "document");
  const [count, setCount] = useState<number | null>(null);

  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const topic = topics.find((t) => t.id === topicId) ?? topics[0];
  const about = headings.find((h) => h.id === aboutId) ?? headings[0];
  const scope = effectiveScope(topic, about);
  const hasHeadings = aboutAvailable(headings);

  // The answer is stored WITH the question it answered, as in the quiz form, so
  // "loading" is derived and cannot stick, and a slow answer for an old scope cannot
  // decide the count for the new one.
  const asked = `${JSON.stringify(scope)}:${attempt}`;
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
        if (result.ok) setCount((c) => (c === null ? null : reconcileCount(c, result.capacity)));
      });
    return () => {
      stale = true;
    };
    // `scope` is covered by `asked`, which is derived from it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asked]);

  const ready = capacity.status === "ready";
  const options = ready ? countOptions(capacity.capacity) : [];
  const line = ready ? capacityLine(capacity.capacity, COPY) : null;
  const live = canGenerate({ title, count }, capacity, busy);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!live || count === null) return;
    setBusy(true);
    setMessage(null);
    const result = await onGenerate({ title, count, scope });
    setBusy(false);
    if (!result.ok) setMessage(result.message);
  }

  return (
    <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col gap-6" noValidate>
      <div className="flex flex-col gap-2">
        <h3 className="text-cal-2xl text-text-strong-950">{COPY.heading}</h3>
        <p className="text-body text-text-sub-600">{COPY.subtitle}</p>
      </div>

      <div className="flex flex-1 flex-col gap-3 overflow-y-auto">
        <Field id={ids.title} label={COPY.titleLabel} required>
          <Input
            id={ids.title}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={COPY.titlePlaceholder}
            autoComplete="off"
          />
        </Field>

        <Field id={ids.topic} label={COPY.topicsLabel} required>
          <Select id={ids.topic} value={topicId} onChange={(e) => setTopicId(e.target.value)}>
            {topics.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
              </option>
            ))}
          </Select>
        </Field>

        <Field id={ids.about} label={COPY.aboutLabel}>
          <Select
            id={ids.about}
            value={aboutId}
            disabled={!hasHeadings}
            onChange={(e) => setAboutId(e.target.value)}
            helper={hasHeadings ? undefined : COPY.noHeadings}
          >
            {headings.map((h) => (
              <option key={h.id} value={h.id}>
                {h.label}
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

      <div className="flex flex-col gap-3">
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
