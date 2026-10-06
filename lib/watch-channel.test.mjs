import test, { after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { openWatchChannel, watchChannelTopic } from "./watch-channel.ts";

/**
 * Every watcher test before this one mounted exactly ONE watcher. That was the
 * general gap behind the third watcher bug to reach a browser past a green suite:
 * the source page mounts two on the same source (the summary's and the quiz's),
 * and Realtime hands the second one the first one's channel. These use the REAL
 * supabase-js client — no network is needed for the registry behaviour, which is
 * where the failure lives — and open several watchers at once, the way the page does.
 */
const sb = createClient("http://127.0.0.1:9", "anon", { realtime: { timeout: 300 } });
after(async () => {
  await sb.removeAllChannels();
  sb.realtime.disconnect();
});

const SOURCE = "7dd3c240-5399-4132-add1-d37346d8bc16";
let n = 0;
const open = (kind, instance = ++n, extra = {}) =>
  openWatchChannel(sb, {
    table: "activities",
    filter: `source_id=eq.${SOURCE}`,
    value: SOURCE,
    instance,
    deliver: () => {},
    subscribed: () => {},
    ...extra,
  });
const settle = () => new Promise((r) => setTimeout(r, 150));
// The client registers a channel as `realtime:<topic>`.
const topics = () => sb.getChannels().map((c) => c.topic.replace(/^realtime:/, ""));

test("the topic carries the instance, so two watchers on one source cannot share a channel", () => {
  assert.notEqual(watchChannelTopic("activities", SOURCE, 1), watchChannelTopic("activities", SOURCE, 2));
  assert.match(watchChannelTopic("activities", SOURCE, 7), new RegExp(`${SOURCE}:7$`));
});

test("two watchers on the same table and source — the summary's and the quiz's — both open", async () => {
  const before = topics().length;
  let closeA, closeB;
  assert.doesNotThrow(() => { closeA = open("summary"); });
  assert.doesNotThrow(() => { closeB = open("quiz"); });
  assert.equal(topics().length, before + 2, "two channels, not one shared");
  assert.equal(new Set(topics()).size, topics().length, "no topic registered twice");
  closeA(); closeB();
  await settle();
});

test("a third watcher on the same source opens as well", async () => {
  const closers = [open("summary"), open("quiz"), open("flashcards")];
  assert.equal(new Set(topics()).size, topics().length);
  closers.forEach((c) => c());
  await settle();
});

test("closing one watcher leaves the other's channel registered", async () => {
  const a = n + 1; const b = n + 2;
  const closeA = open("summary", a);
  const closeB = open("quiz", b);
  const topicB = watchChannelTopic("activities", SOURCE, b);
  closeA();
  await settle();
  assert.ok(topics().includes(topicB), "the quiz watcher's channel survived the summary watcher's cleanup");
  assert.ok(!topics().includes(watchChannelTopic("activities", SOURCE, a)), "the closed one is gone");
  closeB();
  await settle();
});

test("a watcher that re-subscribes at once, while the old channel is still being removed, does not get it back", async () => {
  // Cleanup, then the effect runs again straight away: removeChannel is async and
  // the old topic is still registered when the new watcher opens. With a topic
  // shared by both, the new watcher received the dying channel and its `.on` threw.
  for (let i = 0; i < 5; i++) {
    const close = open("summary", `hot-${i}-a`);
    close();
    assert.doesNotThrow(() => { const again = open("summary", `hot-${i}-b`); again(); }, `round ${i}`);
  }
  await settle();
});

test("the probe names the channel before anything can throw, so the one that refused is visible", async () => {
  const seen = [];
  const close = open("summary", ++n, { log: (event, detail) => seen.push([event, detail?.topic]) });
  const topic = watchChannelTopic("activities", SOURCE, n);
  assert.deepEqual(seen[0], ["channel-open", topic]);
  close();
  await settle();
});

test("the hook builds its channels here, with its own per-watcher instance, and nowhere else", () => {
  const hook = readFileSync(new URL("./use-watched-row.ts", import.meta.url), "utf8");
  assert.match(hook, /openWatchChannel/);
  assert.doesNotMatch(hook, /\.channel\(/, "a topic built in the hook is a topic that can drift back to one per source");
  assert.match(hook, /instance,\n\s+deliver/);
  const mod = readFileSync(new URL("./watch-channel.ts", import.meta.url), "utf8");
  assert.match(mod, /return `watch:\$\{table\}:\$\{value\}:\$\{instance\}`/);
});

test("the source page now mounts THREE watchers on one source (summary, quiz, flashcards): all open, each on its own channel", async () => {
  const before = topics().length;
  for (const kind of ["summary", "quiz", "flashcards"]) open(kind);
  await settle();
  const added = topics().slice(before);
  assert.equal(added.length, 3);
  assert.equal(new Set(added).size, 3, "two watchers were handed one channel");
  const panel = readFileSync(new URL("../components/FlashcardPanel.tsx", import.meta.url), "utf8");
  assert.match(panel, /match: \{ kind: "flashcards" \}/, "the flashcards watcher must filter to its own kind");
});
