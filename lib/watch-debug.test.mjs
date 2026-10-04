/**
 * The probe's trace gets pasted into a chat, and a realtime socket's messages
 * can carry the access token in a URL. So the guarantee under test is not "the
 * helper redacts a string" but "nothing token-shaped reaches window.__graspWatch
 * or the console, however it was passed in" — checked through trace() itself.
 */
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { describeRow, redactString, redactValue, trace } from "./watch-debug.ts";

const b64url = (rand, n) => {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-";
  let s = "";
  for (let i = 0; i < n; i++) s += alphabet[Math.floor(rand() * alphabet.length)];
  return s;
};
const jwt = (rand) => `eyJ${b64url(rand, 30)}.eyJ${b64url(rand, 80)}.${b64url(rand, 43)}`;
let seed = 987654321;
const rand = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);

let logged;
beforeEach(() => {
  logged = [];
  globalThis.window = { localStorage: { getItem: () => "1" } };
  console.info = (...a) => logged.push(JSON.stringify(a));
});
const written = () => JSON.stringify(globalThis.window.__graspWatch ?? []);

test("it records nothing at all unless the flag is set", () => {
  globalThis.window = { localStorage: { getItem: () => null } };
  trace("watcher", "event-received", { row: { id: "x" } });
  assert.equal(globalThis.window.__graspWatch, undefined);
  assert.deepEqual(logged, []);
});

test("the access token in a socket URL never reaches the trace or the console", () => {
  const token = jwt(rand), anon = jwt(rand);
  trace("channel", "channel-status", {
    status: "CHANNEL_ERROR",
    error: `WebSocket connection to 'wss://abc.supabase.co/realtime/v1/websocket?apikey=${anon}&vsn=1.0.0&token=${token}' failed`,
  });
  for (const out of [written(), logged.join("")]) {
    assert.doesNotMatch(out, /eyJ/);
    assert.ok(!out.includes(token.slice(10, 40)) && !out.includes(anon.slice(10, 40)));
    assert.match(out, /CHANNEL_ERROR/, "the part worth reading was lost with it");
  }
});

test("a token inside a system message payload, however deep, is gone", () => {
  const token = jwt(rand);
  trace("channel", "channel-system", {
    payload: { extension: "system", status: "error", message: "bad", meta: { headers: [{ Authorization: `Bearer ${token}` }], access_token: token, nested: { a: { b: `x ${token} y` } } } },
  });
  const out = written();
  assert.doesNotMatch(out, /eyJ/);
  assert.ok(!out.includes(token.slice(5, 35)));
  assert.match(out, /"status":"error"/);
});

test("secret-named keys are masked whatever the value looks like", () => {
  const out = JSON.stringify(redactValue({ apikey: "short", Authorization: "x", session: { a: 1 }, refresh_token: "abc", password: "hunter2", keep: "visible" }));
  assert.doesNotMatch(out, /short|hunter2|abc/);
  assert.match(out, /visible/);
});

test("a row is reduced to ids and states, and everything else is dropped, not masked", () => {
  trace("watcher", "row-delivered", {
    row: {
      id: "11111111-2222-3333-4444-555555555555", status: "processing", kind: "summary",
      updated_at: "2026-10-03T18:49:01.123456+00:00", phase: "covering", phase_pages: [13, 14],
      progress_done: 4, progress_total: 20, error_code: null,
      title: "Measuring Social Impact: A Practical Guide", error_message: "secret document text",
      sections: [{ heading: "Introduction", body: "Impact measurement is how a venture proves…" }],
    },
  });
  const out = written();
  assert.match(out, /11111111-2222-3333-4444-555555555555/);
  assert.match(out, /"status":"processing"/);
  assert.match(out, /"phase":"covering"/);
  assert.doesNotMatch(out, /Measuring|secret document|Impact measurement|Introduction|heading/);
});

test("a row passed under any depth of detail is still reduced", () => {
  trace("panel", "onRow", { wrapper: { row: { id: "abc", status: "ready", title: "Private title" } } });
  assert.doesNotMatch(written(), /Private title/);
  assert.match(written(), /ready/);
});

test("ids and timestamps survive, because they are what the trace is for", () => {
  const id = "9c0aaeaa-1111-4222-8333-444444444444";
  const s = redactString(`realtime:watch:activities:${id} activities_${id} source_id=eq.${id} 2026-10-03T18:49:51.123456+00:00`);
  assert.ok(s.includes(id) && s.includes(`activities_${id}`));
  assert.match(s, /18:49:51/);
});

// Real tokens are long, so the long-run mask catches them whatever else happens.
// These are SHORT on purpose: each is below that mask's threshold, so only the
// named pattern can catch it, and removing the pattern must show.
test("a JWT whose segments are short is still recognised as one", () => {
  const s = redactString("auth eyJhbGci.eyJzdWIi.c2lnbmF0 sent");
  assert.doesNotMatch(s, /eyJ/);
  assert.match(s, /redacted-jwt/);
});
test("a bearer header is masked even when the token is short", () => {
  const s = redactString("Authorization header was Bearer abc123xyz ok");
  assert.doesNotMatch(s, /abc123xyz/);
  assert.match(s, /Bearer \[redacted\]/);
});
test("secret-named query parameters are masked even when the value is short, and the rest of the URL is kept", () => {
  const s = redactString("wss://h.supabase.co/realtime/v1/websocket?apikey=k123&vsn=1.0.0&token=t456");
  assert.doesNotMatch(s, /k123|t456/);
  assert.match(s, /vsn=1\.0\.0/);
  assert.match(s, /websocket/);
});
test("query parameters the assignment pattern does not know (key, auth, sig, jwt) are masked by the query pattern", () => {
  const s = redactString("https://h/x?key=k1&auth=a2&sig=s3&jwt=j4&page=2");
  assert.doesNotMatch(s, /k1|a2|s3|j4/);
  assert.match(s, /page=2/);
});
test("a secret-named assignment in free text is masked even when the value is short", () => {
  const s = redactString('failed: access_token = "shorty" and password: hunter2, ok');
  assert.doesNotMatch(s, /shorty|hunter2/);
  assert.match(s, /failed/);
});

test("any long opaque run is masked even with no recognisable shape", () => {
  const s = redactString(`got ${b64url(rand, 64)} back`);
  assert.match(s, /\[redacted-long\]/);
});

test("Errors, cycles, functions and huge strings cannot break or leak through the writer", () => {
  const token = jwt(rand);
  const cyc = { a: 1 }; cyc.self = cyc;
  trace("x", "y", { e: new Error(`boom ${token}`), cyc, f: () => token, big: "z ".repeat(5000) });
  const out = written();
  assert.doesNotMatch(out, /eyJ/);
  assert.match(out, /circular/);
  assert.ok(out.length < 3000, "an unbounded string went through");
});

test("core fields cannot be overwritten by a detail key", () => {
  trace("watcher", "real-event", { event: "forged", source: "forged", t: -1 });
  const e = globalThis.window.__graspWatch[0];
  assert.equal(e.event, "real-event");
  assert.equal(e.source, "watcher");
  assert.ok(e.t >= 0);
});

test("whatever the secret, wherever it is planted, none of it survives (300 random cases)", () => {
  for (let i = 0; i < 300; i++) {
    const secrets = [jwt(rand), b64url(rand, 32 + Math.floor(rand() * 100))];
    const [a, b] = secrets;
    const shapes = [
      { url: `wss://h/ws?apikey=${a}&vsn=1`, n: 1 },
      { headers: { authorization: `Bearer ${a}` } },
      { message: `token=${a}`, extra: [b] },
      { deep: { a: { b: { c: [`prefix ${a} suffix`, { d: b }] } } } },
      { error: new Error(`failed with ${a}`) },
      { s: `access_token: "${a}"` },
    ];
    trace("fuzz", "case", shapes[i % shapes.length]);
  }
  const out = written() + logged.join("");
  assert.doesNotMatch(out, /eyJ[A-Za-z0-9_-]{8}/);
  // No 20-character slice of any 32+ run survived: scan for any long opaque run.
  assert.doesNotMatch(out, /[A-Za-z0-9_+/=]{32,}/, "a long opaque run reached the trace");
});

test("describeRow keeps only the allowlist", () => {
  assert.deepEqual(describeRow({ id: 1, status: "x", title: "no", sections: [1] }), { id: 1, status: "x" });
  assert.deepEqual(describeRow(null), {});
  assert.deepEqual(describeRow("string"), {});
});
