import {
  callClaude,
  classifyAnthropicError,
  GenerationError,
  parseJsonObject,
} from "./generation.ts";
import assert from "node:assert/strict";

let pass = 0, fail = 0;
function t(name, fn) {
  const done = (ok, e) => {
    if (ok) { console.log("  ok  ", name); pass++; }
    else { console.log("  FAIL", name, "\n        ", e.message); fail++; }
  };
  try {
    const r = fn();
    if (r && typeof r.then === "function") return r.then(() => done(true), (e) => done(false, e));
    done(true);
  } catch (e) { done(false, e); }
}

console.log("classifying the API's failures");
t("an empty credit balance is no_credit, whatever the status", () => {
  const e = classifyAnthropicError(400, "Your credit balance is too low");
  assert.equal(e.code, "no_credit");
  assert.ok(e instanceof GenerationError);
});
t("401 and 403 are an auth failure", () => {
  assert.equal(classifyAnthropicError(401, "x").code, "generation_auth_failed");
  assert.equal(classifyAnthropicError(403, "x").code, "generation_auth_failed");
});
t("429 is rate limiting, 529 and 503 are overload", () => {
  assert.equal(classifyAnthropicError(429, "x").code, "generation_rate_limited");
  assert.equal(classifyAnthropicError(529, "x").code, "generation_overloaded");
  assert.equal(classifyAnthropicError(503, "x").code, "generation_overloaded");
});
t("anything else keeps the status in its message", () => {
  const e = classifyAnthropicError(500, "boom");
  assert.equal(e.code, "generation_failed");
  assert.equal(e.message, "Anthropic 500: boom");
});
t("a GenerationError carries its code and message", () => {
  const e = new GenerationError("some_code", "words");
  assert.equal(e.code, "some_code");
  assert.equal(e.message, "words");
  assert.ok(e instanceof Error);
});

console.log("reading a reply");
t("JSON is found inside prose and code fences", () => {
  assert.deepEqual(parseJsonObject('Here: ```json\n{"a": 1}\n```'), { a: 1 });
});
t("a reply with no object throws", () => {
  assert.throws(() => parseJsonObject("no braces here"), /no JSON object/);
});

console.log("calling the model");
const realFetch = globalThis.fetch;
const stub = (res) => { globalThis.fetch = async (...args) => { stub.calls.push(args); return res; }; stub.calls = []; };
const reply = (body, status = 200) =>
  new Response(typeof body === "string" ? body : JSON.stringify(body), { status });

await t("a finished reply is not truncated", async () => {
  stub(reply({ content: [{ type: "text", text: "hi" }], stop_reason: "end_turn" }));
  assert.deepEqual(await callClaude("k", "sys", "user", 100), { text: "hi", truncated: false });
});
await t("stop_reason max_tokens is reported as truncated, though the HTTP status is 200", async () => {
  stub(reply({ content: [{ type: "text", text: "half" }], stop_reason: "max_tokens" }));
  assert.deepEqual(await callClaude("k", "sys", "user", 100), { text: "half", truncated: true });
});
await t("text blocks are joined and other blocks are ignored", async () => {
  stub(reply({
    content: [{ type: "text", text: "a" }, { type: "tool_use" }, { type: "text", text: "b" }],
    stop_reason: "end_turn",
  }));
  assert.equal((await callClaude("k", "s", "u", 1)).text, "ab");
});
await t("a non-OK response throws the classified error, not a generic one", async () => {
  stub(reply("credit balance is too low", 400));
  await assert.rejects(callClaude("k", "s", "u", 1), (e) => e.code === "no_credit");
});
await t("the request carries the key, the system prompt and the ceiling", async () => {
  stub(reply({ content: [], stop_reason: "end_turn" }));
  await callClaude("secret", "SYSTEM", "USER", 1234);
  const [url, init] = stub.calls[0];
  const body = JSON.parse(init.body);
  assert.equal(url, "https://api.anthropic.com/v1/messages");
  assert.equal(init.headers["x-api-key"], "secret");
  assert.equal(body.system, "SYSTEM");
  assert.equal(body.max_tokens, 1234);
  assert.deepEqual(body.messages, [{ role: "user", content: "USER" }]);
});
globalThis.fetch = realFetch;

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
