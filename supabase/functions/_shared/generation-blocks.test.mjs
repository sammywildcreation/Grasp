import assert from "node:assert/strict";
import { callClaude, callClaudeDetailed, describeBlocks, summariseBlocks } from "./generation.ts";

let pass = 0, fail = 0;
async function t(name, fn) {
  try { await fn(); console.log("  ok  ", name); pass++; }
  catch (e) { console.log("  FAIL", name, "\n        ", e.message); fail++; }
}

await t("each kind of content block is counted with its size", () => {
  const b = summariseBlocks([
    { type: "text", text: "hello" }, { type: "thinking", thinking: "x".repeat(400), signature: "SIG" },
    { type: "text", text: "world!" }, { type: "redacted_thinking", data: "y".repeat(90) },
    { type: "tool_use", name: "t", input: {} },
  ]);
  assert.deepEqual(b, {
    text: { count: 2, chars: 11 }, thinking: { count: 1, chars: 400 },
    redacted_thinking: { count: 1, chars: 90 }, tool_use: { count: 1, chars: 0 },
  });
});
await t("a block with no type is counted as unknown, and junk does not throw", () => {
  assert.deepEqual(summariseBlocks([{}, null, 7, "x"]), { unknown: { count: 4, chars: 0 } });
  assert.deepEqual(summariseBlocks(undefined), {});
  assert.deepEqual(summariseBlocks("not an array"), {});
});
await t("the summary holds only counts and sizes, never any of the content", () => {
  const secret = "SECRET-THOUGHT-AND-DOCUMENT-WORDS";
  const b = summariseBlocks([{ type: "thinking", thinking: secret }, { type: "text", text: secret }]);
  assert.doesNotMatch(JSON.stringify(b), /SECRET/);
  assert.ok(Object.values(b).every((v) => typeof v.count === "number" && typeof v.chars === "number"));
  assert.doesNotMatch(describeBlocks(b), /SECRET/);
});
await t("describeBlocks reads as a log line, and says none when there are none", () => {
  assert.equal(describeBlocks({ text: { count: 1, chars: 2432 }, thinking: { count: 1, chars: 4120 } }), "text×1 (2432 chars), thinking×1 (4120 chars)");
  assert.equal(describeBlocks({}), "none");
  assert.equal(describeBlocks(undefined), "none");
});

const realFetch = globalThis.fetch;
const stub = (payload) => { globalThis.fetch = async () => new Response(JSON.stringify(payload), { status: 200 }); };

await t("callClaudeDetailed reports the blocks, while still joining only the text", async () => {
  stub({ content: [{ type: "thinking", thinking: "t".repeat(300) }, { type: "text", text: "answer" }], stop_reason: "end_turn", usage: { input_tokens: 10, output_tokens: 99 } });
  const r = await callClaudeDetailed("k", "s", "u", 100);
  assert.equal(r.text, "answer");
  assert.deepEqual(r.blocks, { thinking: { count: 1, chars: 300 }, text: { count: 1, chars: 6 } });
  assert.deepEqual(r.usage, { inputTokens: 10, outputTokens: 99 });
});
await t("callClaude's return shape is exactly what the summary has always had, blocks or not", async () => {
  stub({ content: [{ type: "thinking", thinking: "zzz" }, { type: "text", text: "hi" }], stop_reason: "end_turn", usage: { input_tokens: 1, output_tokens: 2 } });
  assert.deepEqual(await callClaude("k", "s", "u", 100), { text: "hi", truncated: false });
});
globalThis.fetch = realFetch;

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
