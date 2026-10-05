/**
 * The parts of talking to the model that every generator shares.
 *
 * Lifted out of generate-summary unchanged, so the quiz and the flashcards ask
 * the model, classify its failures and read its replies exactly the way the
 * summary does. Nothing here knows what is being generated.
 *
 * What is deliberately not here: the halving loop, the handover and the
 * sweep. They close over a function's own chunks and prompts, and moving them
 * would have been a restructure of working code rather than an extraction.
 */

/** Config, not a constant, so models can be compared on rejection rate. */
export const MODEL =
  (typeof Deno !== "undefined" ? Deno.env.get("GENERATION_MODEL") : undefined) ??
  "claude-sonnet-5";

export class GenerationError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

export function classifyAnthropicError(status: number, body: string): GenerationError {
  const lower = body.toLowerCase();
  if (lower.includes("credit balance") || lower.includes("insufficient")) {
    return new GenerationError("no_credit", body);
  }
  if (status === 401 || status === 403) {
    return new GenerationError("generation_auth_failed", body);
  }
  if (status === 429) return new GenerationError("generation_rate_limited", body);
  if (status === 529 || status === 503) {
    return new GenerationError("generation_overloaded", body);
  }
  return new GenerationError("generation_failed", `Anthropic ${status}: ${body}`);
}

/**
 * "default" sends no `thinking` field: whatever the model does by default. Only
 * "disabled" is an override, and it exists for the one thinking experiment.
 */
export type ThinkingMode = "default" | "disabled";

export type Usage = { inputTokens: number; outputTokens: number };

/**
 * What kinds of content block a reply held, and how many characters of each —
 * counts and sizes only, never the content. `callClaude` joins only the text
 * blocks, so anything else the model wrote (reasoning, tool use) is billed as
 * output tokens and counted against `max_tokens` without ever being seen. This
 * is how to find out whether that is happening.
 */
export type BlockSummary = Record<string, { count: number; chars: number }>;

export function summariseBlocks(content: unknown): BlockSummary {
  const out: BlockSummary = {};
  for (const b of Array.isArray(content) ? content : []) {
    const block = (b ?? {}) as Record<string, unknown>;
    const type = typeof block.type === "string" ? block.type : "unknown";
    // The size of whichever field carries the content; the content itself is
    // never read out of this function.
    const size = [block.text, block.thinking, block.data]
      .map((v) => (typeof v === "string" ? v.length : 0))
      .reduce((a, c) => a + c, 0);
    const entry = (out[type] ??= { count: 0, chars: 0 });
    entry.count += 1;
    entry.chars += size;
  }
  return out;
}

/** For a log line: `text×1 (2432 chars), thinking×1 (4120 chars)`. */
export function describeBlocks(blocks: BlockSummary | undefined): string {
  const parts = Object.entries(blocks ?? {}).map(
    ([type, v]) => `${type}×${v.count} (${v.chars} chars)`,
  );
  return parts.length > 0 ? parts.join(", ") : "none";
}
/**
 * A max_tokens cut comes back as HTTP 200 with a truncated body, so `res.ok`
 * says nothing about whether the model finished. stop_reason is the model
 * telling us it was cut off, and ignoring it is how a half-written answer
 * gets treated as a whole one.
 *
 * Also reports what the call cost in tokens. A batch size cannot be tuned
 * without it, and truncation halving hides a batch that is too large as
 * "working, just slower and twice the cost".
 */
export async function callClaudeDetailed(
  apiKey: string,
  system: string,
  user: string,
  maxTokens: number,
  opts?: { thinking?: ThinkingMode },
): Promise<{ text: string; truncated: boolean; usage: Usage; blocks: BlockSummary }> {
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
      "content-type": "application/json",
    },
    body: JSON.stringify({
      model: MODEL,
      max_tokens: maxTokens,
      system,
      messages: [{ role: "user", content: user }],
      // Only ever sent for the experiment arm. The default path sends no
      // `thinking` field at all, exactly as before.
      ...(opts?.thinking === "disabled" ? { thinking: { type: "disabled" } } : {}),
    }),
  });

  if (!res.ok) {
    throw classifyAnthropicError(res.status, (await res.text()).slice(0, 400));
  }

  const payload = await res.json();
  const text = (payload.content ?? [])
    .filter((b: { type: string }) => b.type === "text")
    .map((b: { text: string }) => b.text)
    .join("");
  return {
    text,
    truncated: payload.stop_reason === "max_tokens",
    usage: {
      inputTokens: Number(payload.usage?.input_tokens ?? 0),
      outputTokens: Number(payload.usage?.output_tokens ?? 0),
    },
    blocks: summariseBlocks(payload.content),
  };
}

/** The reply and whether it was cut off. What the summary has always used. */
export async function callClaude(
  apiKey: string,
  system: string,
  user: string,
  maxTokens: number,
): Promise<{ text: string; truncated: boolean }> {
  const { text, truncated } = await callClaudeDetailed(apiKey, system, user, maxTokens);
  return { text, truncated };
}

export function parseJsonObject(text: string): Record<string, unknown> {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start === -1 || end === -1) throw new Error("Model returned no JSON object");
  return JSON.parse(text.slice(start, end + 1));
}

/**
 * One batch, halving until the reply fits.
 *
 * `stop_reason: "max_tokens"` means "that was too much to ask for in one
 * reply". It does not mean the work cannot be done, and failing on it gave up
 * on the rest of a document over one dense page.
 *
 * Raising the ceiling instead would only move the cliff — a denser page finds
 * it again — and the ceiling is per-reply, so it cannot know how much this
 * particular batch needs. Halving asks a smaller question until the answer
 * fits, which needs no number guessed in advance and tunes itself per
 * document. Only the truncated batch is redone, so the cost is one wasted call
 * per halving.
 *
 * A single item that still truncates is the end of the line: there is nothing
 * left to split, and only then does the run go partial.
 *
 * Lifted out of generate-summary unchanged so the quiz halves the same way.
 * `unit` names what is being batched ("chunk", "slot") in the error message.
 */
export async function askWithHalving<I>(opts: {
  items: I[];
  at: number;
  startSize: number;
  unit: string;
  call: (batch: I[]) => Promise<{ text: string; truncated: boolean }>;
  /** Told each time the batch is halved, so the caller can log it its own way. */
  onHalve?: (info: { at: number; from: number; to: number }) => void;
}): Promise<
  | { ok: true; batch: I[]; text: string; size: number }
  | { ok: false; error: GenerationError }
> {
  const { items, at, unit, call, onHalve } = opts;
  let size = opts.startSize;
  for (;;) {
    const batch = items.slice(at, at + size);

    let result: { text: string; truncated: boolean };
    try {
      result = await call(batch);
    } catch (e) {
      if (e instanceof GenerationError) return { ok: false, error: e };
      throw e;
    }

    if (!result.truncated) {
      return { ok: true, batch, text: result.text, size };
    }

    if (batch.length <= 1) {
      return {
        ok: false,
        error: new GenerationError(
          "generation_truncated",
          `A single ${unit} at ${at} could not be answered in one reply`,
        ),
      };
    }

    const next = Math.max(1, Math.floor(batch.length / 2));
    onHalve?.({ at, from: batch.length, to: next });
    size = next;
  }
}

/**
 * Hands the rest of the work to a fresh worker. The response is checked: a
 * refused continuation used to resolve quietly, leaving the activity in
 * `processing` with nobody coming to finish it.
 *
 * Lifted out of generate-summary; `functionName` is the only thing that varies.
 */
export async function selfInvoke(functionName: string, job: Record<string, unknown>) {
  const res = await fetch(
    `${Deno.env.get("SUPABASE_URL")}/functions/v1/${functionName}`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ ...job, internal: true }),
    },
  );
  if (!res.ok) {
    throw new GenerationError(
      "generation_handover_failed",
      `Continuation refused: ${res.status} ${(await res.text()).slice(0, 200)}`,
    );
  }
}
