import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { callClaudeDetailed } from "./generation.ts";

async function bodyFor(opts) {
  const real = globalThis.fetch;
  let sent;
  globalThis.fetch = async (_url, init) => {
    sent = JSON.parse(init.body);
    return new Response(JSON.stringify({ content: [], usage: {} }), { status: 200 });
  };
  try {
    await callClaudeDetailed("k", "s", "u", 100, opts);
  } finally {
    globalThis.fetch = real;
  }
  return sent;
}

test("the default path sends no thinking field at all", async () => {
  assert.equal("thinking" in (await bodyFor(undefined)), false);
  assert.equal("thinking" in (await bodyFor({})), false);
  assert.equal("thinking" in (await bodyFor({ thinking: "default" })), false);
});

test("the experiment arm sends thinking disabled, and nothing else changes", async () => {
  const off = await bodyFor({ thinking: "disabled" });
  assert.deepEqual(off.thinking, { type: "disabled" });
  const on = await bodyFor(undefined);
  const { thinking, ...rest } = off;
  assert.deepEqual(rest, on);
});

test("the request field is experiment-only: gated by a secret, refused not ignored, recorded on every run", () => {
  const src = fs.readFileSync(new URL("../generate-quiz/index.ts", import.meta.url), "utf8");
  assert.match(src, /QUIZ_THINKING_EXPERIMENT/);
  assert.match(src, /experiment_disabled/);
  assert.match(src, /thinking_mode: thinking/);
  assert.match(src, /thinking: job\.thinking \?\? "default"/);
  // Carried on the job, so a handover stays on one arm.
  assert.match(src, /thinking,\n    \}\),/);
});

test("a rejection is written against its quiz, so replacing the quiz takes it away", () => {
  const src = fs.readFileSync(new URL("../generate-quiz/index.ts", import.meta.url), "utf8");
  assert.match(src, /quiz_run_id: job\.quizRunId/);
});
