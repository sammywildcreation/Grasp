"use client";

import { useCallback, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "./Button";
import { Icon } from "./Icon";
import { createLinkSource, previewLink, startLinkIngest } from "@/app/(app)/actions";
import { useWatchedRow } from "@/lib/use-watched-row";
import { afterTyping, canSubmit, failureCopy, failureFromLost, isBusy, linkMeta, LINK_COPY, onSourceRow, shouldWatch, type LinkBoxState, type LinkPreview } from "@/lib/link-box";
import { lostFromError, SESSION_LOST_COPY } from "@/lib/lost";
import { signInAgainHref } from "@/lib/auth/session-ended";

/**
 * The link row, from `Home dashboard link detected` and `Link failed — cannot fetch` (14 Nov 2026), on Home and as the fourth New source tab: one component in both places.
 *
 * THE SHAPE: paste an address; Grasp fetches it on the server and shows the preview row (thumbnail, title, host and length, and the kind the page declares). "Add as source"
 * turns the page's text into a source with PARTS. A page with too little to read is refused HERE, at the preview, with its reason, so nothing dead reaches the Library.
 * A link that cannot be read is a normal outcome: the card says so plainly and offers Try again. There is no retry loop and nothing is fetched until the reader presses.
 *
 * DIVERGENCES FROM THE FRAMES, each recorded (14 Nov 2026): `Add as source` and `Try again` are the DARK primary button where the frames draw them orange (the 7 Oct rule,
 * and Sam's 14 Nov ruling: New source is the one orange button); the card's meta line is `text/sub-600` where the frame draws `#99a0ae` (2.63:1); the failure body is
 * `state/error/text` where the frame draws `#fb3748` (3.35:1 on white, under what 12px text needs); the radius 15 and 16 of the frame are the scale's 14.
 * The thumbnail is the page's own declared picture, loaded by the reader's browser with no referrer (Grasp does not copy it), and the link glyph where there is none or it fails.
 */
export function LinkBox({ initial = { s: "idle" } as LinkBoxState }: { initial?: LinkBoxState }) {
  const [state, setState] = useState<LinkBoxState>(initial);
  const [value, setValue] = useState(initial.s === "idle" ? "" : "url" in initial ? initial.url : "");
  const [sourceId, setSourceId] = useState<string | null>(null);
  const router = useRouter();
  const field = useRef<HTMLInputElement>(null);

  const check = useCallback(async (raw: string) => {
    const url = raw.trim();
    if (!url) return;
    setState({ s: "checking", url });
    try {
      const r = await previewLink(url);
      setState(r.ok ? { s: "preview", url, preview: r.preview } : { s: "failed", url, reason: r.reason });
    } catch {
      setState({ s: "failed", url, reason: "service" });
    }
  }, []);

  const add = useCallback(async (url: string, preview: LinkPreview) => {
    setState({ s: "adding", url, preview });
    try {
      const t = await createLinkSource(preview.url, preview.title);
      if (!t.ok) {
        setState({ s: "failed", url, reason: "service" });
        return;
      }
      setSourceId(t.sourceId);
    } catch {
      setState({ s: "failed", url, reason: "service" });
    }
  }, []);

  // After the row exists the page is read in the background. Subscribe first, start once the channel is live (the same rule as every other upload).
  useWatchedRow<{ status: string; error_code: string | null }>({
    table: "sources",
    select: "status, error_code",
    filter: `id=eq.${sourceId ?? ""}`,
    enabled: shouldWatch(state, sourceId),
    isTerminal: (row) => row.status === "ready" || row.status === "failed",
    onRow: (row) => {
      const outcome = onSourceRow(row, sourceId);
      if (outcome && "go" in outcome) router.push(outcome.go);
      if (outcome && "fail" in outcome) {
        setSourceId(null);
        setState((cur) => ("url" in cur ? { s: "failed", url: cur.url, reason: outcome.fail } : cur));
      }
    },
    start: async () => {
      if (!sourceId) return;
      const started = await startLinkIngest(sourceId);
      if (!started.ok) {
        setSourceId(null);
        setState((cur) => ("url" in cur ? { s: "failed", url: cur.url, reason: "service" } : cur));
      }
    },
    // The request to start never reached the server (it rejected), or the row can no longer be read: either way the box would sit on
    // "adding" for ever. Both end in the failure it already shows when the service does not answer.
    onStartError: () => {
      setSourceId(null);
      setState((cur) => ("url" in cur ? { s: "failed", url: cur.url, reason: "service" } : cur));
    },
    onError: (error) => {
      setSourceId(null);
      setState((cur) => (cur.s === "adding" ? { s: "failed", url: cur.url, reason: failureFromLost(lostFromError(error)) } : cur));
    },
  });

  return (
    <LinkBoxView
      state={state}
      value={value}
      fieldRef={field}
      onChange={(v) => {
        setValue(v);
        // Typing after a result starts over: a preview belongs to the address it was made for.
        setState(afterTyping(state));
      }}
      onSubmit={() => void check(value)}
      onAdd={() => state.s === "preview" && void add(state.url, state.preview)}
      onRetry={() => void check(value)}
      onClear={() => {
        setValue("");
        setSourceId(null);
        setState({ s: "idle" });
        field.current?.focus();
      }}
    />
  );
}

/** The row and its card, with no state of its own: the style guide shows every state through it, and the tests render it. */
export function LinkBoxView({
  state,
  value,
  fieldRef,
  onChange,
  onSubmit,
  onAdd,
  onRetry,
  onClear,
}: {
  state: LinkBoxState;
  value: string;
  fieldRef?: React.Ref<HTMLInputElement>;
  onChange?: (value: string) => void;
  onSubmit?: () => void;
  onAdd?: () => void;
  onRetry?: () => void;
  onClear?: () => void;
}) {
  const busy = isBusy(state);
  return (
    <div className="flex w-full max-w-[816px] flex-col gap-3 rounded-14 bg-bg-weak-50 px-2.5 py-2 sm:px-5 sm:py-3">
      <form
        className="flex items-center gap-2.5 sm:gap-5"
        onSubmit={(e) => {
          e.preventDefault();
          if (canSubmit(state, value)) onSubmit?.();
        }}
      >
        <span className="flex size-10 shrink-0 items-center justify-center rounded-12 bg-bg-white-0 text-text-strong-950 sm:size-[50px] sm:rounded-14">
          <Icon name="link-05" className="size-6" />
        </span>
        <input
          ref={fieldRef}
          type="url"
          inputMode="url"
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          value={value}
          readOnly={!onChange}
          disabled={busy}
          onChange={(e) => onChange?.(e.target.value)}
          aria-label={LINK_COPY.fieldLabel}
          placeholder={LINK_COPY.placeholder}
          className="min-w-0 flex-1 bg-transparent text-body text-text-strong-950 outline-none placeholder:text-text-sub-600 disabled:text-text-sub-600 sm:text-body-large"
        />
        <button
          type="submit"
          disabled={!canSubmit(state, value)}
          aria-label={LINK_COPY.submit}
          className="flex size-8 shrink-0 items-center justify-center rounded-full bg-bg-strong-950 text-text-white-0 transition-colors enabled:hover:bg-hover-strong disabled:cursor-not-allowed disabled:bg-bg-soft-200 disabled:text-text-soft-400"
        >
          <Icon name="arrow-right-02" className="size-4" />
        </button>
      </form>

      {state.s === "checking" ? (
        <p role="status" className="px-1 pb-1 text-small text-text-sub-600">
          {LINK_COPY.checking}
        </p>
      ) : null}

      {state.s === "preview" || state.s === "adding" ? (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2.5 rounded-12 bg-bg-white-0 p-2.5 sm:flex-nowrap">
          <Thumb image={state.preview.image} />
          <div className="min-w-40 flex-1">
            <p className="truncate text-ui-label text-text-strong-950">{state.preview.title}</p>
            <p className="truncate text-caption text-text-sub-600">{linkMeta(state.preview)}</p>
          </div>
          {state.s === "adding" ? (
            <p role="status" className="ml-auto shrink-0 pr-2 text-small text-text-sub-600">
              {LINK_COPY.adding}
            </p>
          ) : (
            <div className="ml-auto flex shrink-0 items-center gap-2">
              <Button variant="primary" className="h-10 shrink-0 rounded-10 px-4" onClick={onAdd}>
                {LINK_COPY.add}
              </Button>
              <ClearButton onClear={onClear} />
            </div>
          )}
        </div>
      ) : null}

      {state.s === "failed" ? <FailedCard reason={state.reason} onRetry={onRetry} onClear={onClear} /> : null}
    </div>
  );
}

function FailedCard({ reason, onRetry, onClear }: { reason: Parameters<typeof failureCopy>[0]; onRetry?: () => void; onClear?: () => void }) {
  const copy = failureCopy(reason);
  return (
    <div role="alert" className="flex flex-wrap items-center gap-x-3 gap-y-2.5 rounded-12 bg-bg-white-0 p-2.5 sm:flex-nowrap">
      <div className="min-w-40 flex-1 px-1">
        <p className="text-ui-label text-text-strong-950">{copy.title}</p>
        {copy.body ? <p className="text-caption text-state-error-text">{copy.body}</p> : null}
      </div>
      <div className="ml-auto flex shrink-0 items-center gap-2">
        <Button
          variant="primary"
          className="h-10 shrink-0 rounded-10 px-4"
          onClick={reason === "session" ? () => window.location.assign(signInAgainHref(window.location.pathname)) : onRetry}
        >
          {reason === "session" ? SESSION_LOST_COPY.action : LINK_COPY.retry}
        </Button>
        <ClearButton onClear={onClear} />
      </div>
    </div>
  );
}

function ClearButton({ onClear }: { onClear?: () => void }) {
  return (
    <button
      type="button"
      onClick={onClear}
      aria-label={LINK_COPY.dismiss}
      className="flex size-8 shrink-0 items-center justify-center rounded-10 text-text-sub-600 transition-colors hover:bg-hover-weak hover:text-text-strong-950"
    >
      <Icon name="cancel-01" className="size-4" />
    </button>
  );
}

/** The page's own declared picture, or the link glyph. No referrer is sent and nothing is copied; if it will not load, the glyph shows. */
function Thumb({ image }: { image: string | null }) {
  const [failed, setFailed] = useState(false);
  return (
    <div className="flex h-11 w-18 shrink-0 items-center justify-center overflow-hidden rounded-8 bg-bg-soft-200 text-text-sub-600">
      {image && !failed ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={image} alt="" referrerPolicy="no-referrer" loading="lazy" onError={() => setFailed(true)} className="size-full object-cover" />
      ) : (
        <Icon name="link-05" className="size-5" />
      )}
    </div>
  );
}
