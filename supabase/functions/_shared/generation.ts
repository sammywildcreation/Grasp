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
 * A max_tokens cut comes back as HTTP 200 with a truncated body, so `res.ok`
 * says nothing about whether the model finished. stop_reason is the model
 * telling us it was cut off, and ignoring it is how a half-written answer
 * gets treated as a whole one.
 */
export async function callClaude(
  apiKey: string,
  system: string,
  user: string,
  maxTokens: number,
): Promise<{ text: string; truncated: boolean }> {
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
  return { text, truncated: payload.stop_reason === "max_tokens" };
}

export function parseJsonObject(text: string): Record<string, unknown> {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start === -1 || end === -1) throw new Error("Model returned no JSON object");
  return JSON.parse(text.slice(start, end + 1));
}
