/**
 * The Record screen, driven in a real browser with a real signal (Record, 11 Nov 2026).
 *
 * Chrome is launched with a FAKE microphone that plays real speech (macOS `say`), and this uses the style guide's `RecorderPreview`: the real mic check, the
 * real `MediaRecorder`, and Stop SHOWS what it made instead of uploading it. It proves, in order:
 *   - the mic check: the bars move and "We can hear you" appears; the subject field is optional and Start works with it empty;
 *   - recording: the clock runs, Pause stops it and Resume carries on, and the recording's length is the RECORDED time (the pause is not in it);
 *   - NOTHING IS SENT while recording: not one fetch or XHR between Start and Stop (the screen says so, and this is what makes it true);
 *   - barely hearing you: a very quiet signal raises Sam's warning while the recording KEEPS RUNNING, and Stop still works;
 *   - leaving mid-recording is asked about: a click on an in-app link and the Back button are intercepted (and can be refused, which keeps recording),
 *     and closing the tab raises the browser's own prompt;
 *   - the microphone refused / missing / busy are said honestly, each its own words;
 *   - screenshots of every state, light and dark (the style guide shows both), at 390 and 360, into $RECORD_SHOTS_DIR.
 *
 * NOT IN `npm run verify`: needs Chrome, macOS `say`/`afconvert`, a running server (BASE_URL, default http://localhost:3000) and about three minutes.
 * Exits 2 without Chrome or a server. WHAT IT CANNOT SEE: a person's real microphone, another browser, a real phone's screen lock, the upload after Stop.
 */
import { chromium } from "playwright-core";
import { readFileSync, writeFileSync, mkdtempSync, mkdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const SHOTS = process.env.RECORD_SHOTS_DIR ?? join(tmpdir(), "grasp-record-shots");
mkdirSync(SHOTS, { recursive: true });

function speechWav(gain) {
  const dir = mkdtempSync(join(tmpdir(), "grasp-recui-"));
  const text =
    "Measuring social impact starts with a plain question: what changed for the people you serve, and how would you know? " +
    "A funder wants to see evidence that the change is real, not a story about activity. Outputs are what you did, outcomes are what changed.";
  execFileSync("say", ["-o", join(dir, "s.aiff"), text]);
  execFileSync("afconvert", ["-f", "WAVE", "-d", "LEI16@48000", "-c", "1", join(dir, "s.aiff"), join(dir, "s.wav")]);
  const wav = readFileSync(join(dir, "s.wav"));
  const pcm = Buffer.from(wav.subarray(wav.indexOf("data") + 8));
  for (let i = 0; i + 1 < pcm.length; i += 2) pcm.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(pcm.readInt16LE(i) * gain))), i);
  const head = Buffer.alloc(44);
  head.write("RIFF", 0); head.writeUInt32LE(36 + pcm.length, 4); head.write("WAVEfmt ", 8);
  head.writeUInt32LE(16, 16); head.writeUInt16LE(1, 20); head.writeUInt16LE(1, 22); head.writeUInt32LE(48000, 24);
  head.writeUInt32LE(96000, 28); head.writeUInt16LE(2, 32); head.writeUInt16LE(16, 34); head.write("data", 36); head.writeUInt32LE(pcm.length, 40);
  const out = join(dir, "speech.wav");
  writeFileSync(out, Buffer.concat([head, pcm]));
  return out;
}

const failures = [];
const check = (ok, what) => {
  console.log(`  ${ok ? "✓" : "✗"} ${what}`);
  if (!ok) failures.push(what);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function launch(gain, extra = {}) {
  const args = extra.args ?? ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", `--use-file-for-fake-audio-capture=${speechWav(gain)}`];
  let browser;
  try {
    browser = await chromium.launch({ channel: "chrome", args });
  } catch (e) {
    console.error("Could not start Chrome.\n" + String(e instanceof Error ? e.message : e));
    process.exit(2);
  }
  const context = await browser.newContext({ permissions: extra.permissions ?? ["microphone"], viewport: extra.viewport ?? { width: 1280, height: 900 } });
  if (extra.init) await context.addInitScript(extra.init);
  const page = await context.newPage();
  try {
    await page.goto(BASE + "/styleguide", { waitUntil: "domcontentloaded", timeout: 30000 });
  } catch (e) {
    console.error(`No server answering at ${BASE}.\n` + String(e instanceof Error ? e.message : e));
    await browser.close();
    process.exit(2);
  }
  return { browser, context, page };
}
const preview = (page, i = 0) => page.locator("[data-record-preview]").nth(i);
const phaseOf = (page, i = 0) => preview(page, i).locator("[data-recorder-phase]").first().getAttribute("data-recorder-phase");
async function waitPhase(page, phase, i = 0, timeout = 15000) {
  await page.waitForFunction(([idx, ph]) => document.querySelectorAll("[data-record-preview]")[idx]?.querySelector("[data-recorder-phase]")?.getAttribute("data-recorder-phase") === ph, [i, phase], { timeout }).catch(() => {});
  return (await phaseOf(page, i)) === phase;
}
const clockOf = async (page, i = 0) => (await preview(page, i).locator('[role="timer"]').textContent())?.trim();

/* ------------------------------------------------------------------------------------------------ 1. the whole recording, normal level */
console.log("\n1. the mic check, a recording with a pause, and nothing sent:");
{
  const { browser, page } = await launch(1);
  const p = preview(page);
  await p.scrollIntoViewIfNeeded();
  check(await waitPhase(page, "ready"), "the screen asks for the microphone on arrival and reaches the mic check (permission given)");
  await page.waitForSelector('[data-record-preview] >> text="We can hear you"', { timeout: 6000 }).catch(() => {});
  check((await p.getByText("We can hear you", { exact: true }).count()) === 1, "the mic check says 'We can hear you' when the signal arrives");
  await sleep(2500); // the bars are a history of the last few seconds: give speech time to fill them
  const heights = await p.evaluate((el) => [...el.querySelectorAll("span.rounded-2")].map((s) => Math.round(parseFloat(s.style.height))));
  check(new Set(heights).size > 6, `and the bars move (${new Set(heights).size} different heights across ${heights.length} bars)`);
  check((await p.getByRole("button", { name: "Start recording" }).isEnabled()), "Start works with the subject field EMPTY: the field is optional");
  check((await p.getByText("Optional", { exact: true }).count()) === 1, "and the field says it is optional");
  await p.getByLabel("What is this about?").fill("Impact measurement — Week 3");

  const netDuring = [];
  page.on("request", (r) => {
    if (recordingNow) netDuring.push(`${r.method()} ${r.resourceType()} ${r.url().slice(0, 90)}`);
  });
  var recordingNow = false;
  const tStart = Date.now();
  // Listening BEFORE Start is pressed: a request fired by Start itself must count too.
  recordingNow = true;
  await p.getByRole("button", { name: "Start recording" }).click();
  check(await waitPhase(page, "recording"), "Start begins recording");
  await sleep(3500);
  const c1 = await clockOf(page);
  check(c1 !== "00:00", `the clock runs (${c1})`);
  const pauseAt = Date.now();
  await p.getByRole("button", { name: "Pause", exact: true }).click();
  check(await waitPhase(page, "paused"), "Pause pauses");
  check((await p.getByRole("button", { name: "Resume", exact: true }).count()) === 1 && (await p.getByText("Paused", { exact: true }).count()) === 1, "the button becomes Resume and the status says Paused");
  const cp1 = await clockOf(page);
  await sleep(2500);
  const cp2 = await clockOf(page);
  check(cp1 === cp2, `the clock does not run while paused (${cp1} then ${cp2})`);
  const pausedMs = Date.now() - pauseAt;
  await p.getByRole("button", { name: "Resume", exact: true }).click();
  check(await waitPhase(page, "recording"), "Resume carries on");
  await sleep(3500);
  await p.getByRole("button", { name: "Stop and transcribe" }).click();
  const stoppedAt = Date.now();
  recordingNow = false;
  await page.waitForSelector("[data-record-result]", { timeout: 10000 });
  const r = page.locator("[data-record-result]").first();
  const ms = Number(await r.locator("[data-result-ms]").textContent());
  const type = await r.locator("[data-result-type]").textContent();
  const bytes = Number(await r.locator("[data-result-bytes]").textContent());
  const expected = stoppedAt - tStart - pausedMs;
  check(Math.abs(ms - expected) < 1800, `the length is the RECORDED time, not the wall time: ${ms} ms for about ${expected} ms of recording (the pause of ${pausedMs} ms is not in it)`);
  check(/^audio\/webm/.test(type) && bytes > 5000, `Stop hands over a ${type} of ${bytes} bytes`);
  check((await r.locator("[data-result-title]").textContent()) === "Impact measurement — Week 3" && (await r.locator("[data-result-subject]").textContent()) === "Impact measurement — Week 3", "and carries the subject, which names the recording until Grasp writes a better title");
  const calls = netDuring.filter((x) => /\b(fetch|xhr)\b/.test(x));
  check(calls.length === 0, `NOTHING WAS SENT while recording: ${calls.length} fetch or XHR requests between Start and Stop${calls.length ? " (" + calls.join("; ") + ")" : ""}`);
  await browser.close();
}

/* ------------------------------------------------------------------------------------------------ 2. barely hearing you */
console.log("\n2. barely hearing you (a signal 60 dB down):");
{
  const { browser, page } = await launch(0.001);
  const p = preview(page);
  await p.scrollIntoViewIfNeeded();
  await waitPhase(page, "ready");
  await p.getByRole("button", { name: "Start recording" }).click();
  await waitPhase(page, "recording");
  const t0 = Date.now();
  let warned = false;
  for (let i = 0; i < 40 && !warned; i++) {
    await sleep(500);
    warned = (await p.getByText("Move closer, or check nothing is covering the mic", { exact: true }).count()) === 1;
  }
  const after = Date.now() - t0;
  check(warned, `the warning appears (after ${(after / 1000).toFixed(1)} s)`);
  check(after <= 14000, "within seconds: while it can still be fixed");
  check((await p.getByText("We are barely picking anything up", { exact: true }).count()) === 1, "with its status line");
  check((await p.getByText(/We will keep recording either way/).count()) === 1, "and Sam's explanation, verbatim");
  const c1 = await clockOf(page);
  await sleep(1500);
  const c2 = await clockOf(page);
  check(c1 !== c2 && (await phaseOf(page)) === "recording", `RECORDING CONTINUES while it warns (${c1} then ${c2}): it never stops or blocks`);
  check(await p.getByRole("button", { name: "Stop and transcribe" }).isEnabled(), "and Stop is still there");
  await p.screenshot({ path: join(SHOTS, "low-desktop-light.png") });
  await p.getByRole("button", { name: "Stop and transcribe" }).click();
  await page.waitForSelector("[data-record-result]", { timeout: 10000 });
  check(Number(await page.locator("[data-result-bytes]").first().textContent()) > 0, "and Stop keeps what was recorded");
  await browser.close();
}

/* ------------------------------------------------------------------------------------------------ 3. leaving mid-recording */
console.log("\n3. leaving mid-recording is asked about:");
{
  const { browser, page } = await launch(1);
  const p = preview(page);
  await p.scrollIntoViewIfNeeded();
  await waitPhase(page, "ready");
  await p.getByRole("button", { name: "Start recording" }).click();
  await waitPhase(page, "recording");
  const dialogs = [];
  page.on("dialog", async (d) => {
    dialogs.push({ type: d.type(), message: d.message() });
    if (decide === "stay") await d.dismiss();
    else await d.accept();
  });
  var decide = "stay";
  const url0 = page.url();

  // (a) a click on an in-app link
  await page.evaluate(() => {
    const a = document.createElement("a");
    a.id = "leave-link";
    a.href = "/library";
    a.textContent = "library";
    document.body.prepend(a);
  });
  await page.locator("#leave-link").dispatchEvent("click");
  await sleep(500);
  check(dialogs.length === 1 && dialogs[0].type === "confirm" && /still recording/i.test(dialogs[0].message) && /lost/.test(dialogs[0].message), `clicking a link in the app asks first: "${(dialogs[0]?.message ?? "").split("\n")[0]}"`);
  check(page.url() === url0 && (await phaseOf(page)) === "recording", "and 'Cancel' stays on the page, still recording");

  // (b) the Back button
  dialogs.length = 0;
  await page.evaluate(() => history.back());
  await sleep(700);
  check(dialogs.length === 1 && /still recording/i.test(dialogs[0]?.message ?? ""), "the Back button asks first");
  check(page.url() === url0 && (await phaseOf(page)) === "recording", "and staying keeps recording, on the same page");
  dialogs.length = 0;
  await page.evaluate(() => history.back());
  await sleep(700);
  check(dialogs.length === 1 && (await phaseOf(page)) === "recording", "and the NEXT Back asks again (the guard put itself back)");

  // (c) closing the tab: the browser's own prompt
  const closed = [];
  page.on("dialog", (d) => closed.push(d.type()));
  await page.close({ runBeforeUnload: true });
  await sleep(500);
  check(closed.includes("beforeunload"), "closing the tab raises the browser's own 'leave site?' prompt");
  check(!page.isClosed(), "and refusing it keeps the page open");

  // finally leave for real: accept the in-app prompt, and it goes
  decide = "leave";
  dialogs.length = 0;
  const page2 = await (async () => { const ctxPages = page.context().pages(); return ctxPages[0]; })();
  await page2.evaluate(() => { document.getElementById("leave-link")?.click(); });
  await sleep(1200);
  check(dialogs.length >= 1 && !page2.url().endsWith("/styleguide"), `and accepting leaves (now ${new URL(page2.url()).pathname})`);
  await browser.close();
}

/* ------------------------------------------------------------------------------------------------ 3b. STOP MEANS TRANSCRIBE */
console.log("\n3b. Stop hands the recording on, and nobody is asked anything (Sam's real test fired the guard at Stop):");
{
  const phaseNow = (page) => page.evaluate(() => document.querySelector("[data-handoff-phase]")?.getAttribute("data-handoff-phase") ?? "idle");
  const open = async (browser) => {
    const ctx = await browser.newContext({ permissions: ["microphone"] });
    const page = await ctx.newPage();
    const dialogs = [];
    let decide = "stay";
    page.on("dialog", async (d) => { dialogs.push({ type: d.type(), message: d.message() }); if (decide === "stay") await d.dismiss(); else await d.accept(); });
    await page.goto(BASE + "/styleguide", { waitUntil: "domcontentloaded", timeout: 30000 });
    const rec = page.locator("[data-handoff-preview]").first();
    await rec.scrollIntoViewIfNeeded();
    await page.waitForFunction(() => document.querySelector("[data-handoff-preview] [data-recorder-phase]")?.getAttribute("data-recorder-phase") === "ready", null, { timeout: 15000 }).catch(() => {});
    return { page, rec, dialogs, setDecide: (v) => (decide = v) };
  };
  // (a) press Stop: no dialog, the saving screen appears, then "saved"
  {
    const { browser } = await launch(1);
    const { page, rec, dialogs } = await open(browser);
    const url0 = page.url();
    await rec.getByRole("button", { name: "Start recording" }).click();
    await sleep(2500);
    await rec.getByRole("button", { name: "Stop and transcribe" }).click();
    await page.waitForFunction(() => !!document.querySelector("[data-handoff-phase]"), null, { timeout: 8000 });
    await sleep(500); // the browser delivers any history move a moment later: this is when the old guard asked
    check((await phaseNow(page)) === "saving", "Stop hands the recording to the saving screen");
    await page.waitForFunction(() => document.querySelector("[data-handoff-phase]")?.getAttribute("data-handoff-phase") === "saved", null, { timeout: 8000 }).catch(() => {});
    await sleep(500);
    check((await phaseNow(page)) === "saved", "and the save completes");
    check(dialogs.length === 0, `STOP MEANS TRANSCRIBE: no dialog at Stop, none while saving, none when it is saved (${dialogs.length} asked${dialogs.length ? ": " + dialogs.map((d) => d.type + " " + JSON.stringify(d.message.split("\n")[0])).join("; ") : ""})`);
    check(page.url() === url0, "and the reader was not moved anywhere");
    // once saved, the guard is gone: the reader's own Back leaves without a question
    await page.evaluate(() => history.back()).catch(() => {}); // the page really does navigate away: the context is destroyed, which is the point
    await sleep(900);
    check(dialogs.length === 0 && page.url() !== url0, `once saved, the reader's own Back is not asked about and simply goes (now ${page.url().slice(0, 40)})`);
    await browser.close();
  }
  // (b) the reader's OWN Back during the save IS asked about: the guard stayed on across the hand-off
  {
    const { browser } = await launch(1);
    const { page, rec, dialogs } = await open(browser);
    const url0 = page.url();
    await rec.getByRole("button", { name: "Start recording" }).click();
    await sleep(2000);
    await rec.getByRole("button", { name: "Stop and transcribe" }).click();
    await page.waitForFunction(() => document.querySelector("[data-handoff-phase]")?.getAttribute("data-handoff-phase") === "saving", null, { timeout: 8000 });
    await sleep(400);
    check(dialogs.length === 0, "nothing asked yet: only the reader trying to leave asks");
    await page.evaluate(() => history.back());
    await sleep(500);
    check(dialogs.length === 1 && /not saved yet/i.test(dialogs[0].message), `the reader pressing Back while it is saving IS asked: "${(dialogs[0]?.message ?? "").split("\n")[0]}"`);
    check(page.url() === url0, "and staying keeps them on the page");
    await page.waitForFunction(() => document.querySelector("[data-handoff-phase]")?.getAttribute("data-handoff-phase") === "saved", null, { timeout: 8000 }).catch(() => {});
    await sleep(500);
    check((await phaseNow(page)) === "saved" && dialogs.length === 1, "the save carries on behind the question and finishes");
    await browser.close();
  }
}

/* ------------------------------------------------------------------------------------------------ 3c. the microphone goes away mid-recording */
console.log("\n3c. the microphone is taken away MID-RECORDING (Sam blocked it and it 'just stopped'):");
for (const [name, permission, expected] of [["unplugged or lost", "granted", "mic_lost"], ["blocked", "denied", "mic_blocked"]]) {
  // The streams are kept so the test can end their tracks the way the browser does when a device goes or a permission is taken away; and the permission
  // the page reads afterwards is set to what a real block would leave it at (headless Chrome with a fake microphone does not honour a live revocation).
  const init = `
    const g = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia = async (c) => { const s = await g(c); (window.__mics ??= []).push(s); return s; };
    const q = navigator.permissions.query.bind(navigator.permissions);
    navigator.permissions.query = async (d) => (d && d.name === "microphone" ? { state: "${permission}" } : q(d));`;
  const { browser, page } = await launch(1, { init });
  const p = preview(page);
  await p.scrollIntoViewIfNeeded();
  await waitPhase(page, "ready");
  await p.getByRole("button", { name: "Start recording" }).click();
  await waitPhase(page, "recording");
  const t0 = Date.now();
  await sleep(3500);
  const wall = Date.now() - t0;
  await page.evaluate(() => window.__mics.forEach((s) => s.getTracks().forEach((t) => t.stop())));
  let got = true;
  await page.waitForSelector("[data-record-result]", { timeout: 6000 }).catch(() => (got = false));
  check(got, `${name}: the recording does not just stop: it is handed on as a finished recording`);
  if (got) {
    const r = page.locator("[data-record-result]").first();
    const text = (await r.textContent()) ?? "";
    check(text.includes(`Stopped (${expected})`), `${name}: and the reason is named: ${expected} (the screen says ${/Stopped \((\w+)\)/.exec(text)?.[1]})`);
    const ms = Number(await r.locator("[data-result-ms]").textContent());
    const bytes = Number(await r.locator("[data-result-bytes]").textContent());
    check(bytes > 5000 && Math.abs(ms - wall) < 1800, `${name}: and EVERYTHING recorded is kept (${bytes} bytes, ${ms} ms for about ${wall} ms)`);
  }
  await browser.close();
}

/* ------------------------------------------------------------------------------------------------ 4. the microphone cannot be used */
console.log("\n4. the microphone refused, missing or busy:");
for (const [name, errName, phase, title] of [
  ["refused", "NotAllowedError", "denied", "Grasp can't use your microphone"],
  ["missing", "NotFoundError", "no_mic", "No microphone found"],
  ["busy", "NotReadableError", "busy", "Your microphone is busy"],
]) {
  const { browser, page } = await launch(1, { init: `navigator.mediaDevices.getUserMedia = async () => { throw new DOMException("x", "${errName}"); };` });
  await preview(page).scrollIntoViewIfNeeded();
  const got = await waitPhase(page, phase);
  check(got, `${name}: the screen says so (${phase})`);
  check((await preview(page).getByText(title, { exact: true }).count()) === 1, `${name}: in its own words, "${title}"`);
  check(await preview(page).getByRole("button", { name: "Start recording" }).isDisabled(), `${name}: Start is off`);
  check((await preview(page).getByRole("button", { name: "Try again", exact: true }).count()) === 1, `${name}: and it offers Try again`);
  await preview(page).screenshot({ path: join(SHOTS, `${phase}-desktop-light.png`) });
  await browser.close();
}
{
  // a real refusal by the browser, not a stub
  const { browser, page } = await launch(1, { args: ["--use-fake-device-for-media-stream", "--deny-permission-prompts"], permissions: [] });
  await preview(page).scrollIntoViewIfNeeded();
  check(await waitPhase(page, "denied"), "a REAL refusal by the browser (permission prompt denied) reads the same way: denied");
  await browser.close();
}

/* ------------------------------------------------------------------------------------------------ 5. screenshots, light and dark, 390 and 360 */
console.log("\n5. screenshots (light and dark, 390 and 360):");
for (const [w, h] of [[390, 844], [360, 740]]) {
  const { browser, page } = await launch(1, { viewport: { width: w, height: h } });
  await preview(page, 0).scrollIntoViewIfNeeded();
  await waitPhase(page, "ready", 0);
  await waitPhase(page, "ready", 1);
  await sleep(1200);
  for (const [i, theme] of [[0, "light"], [1, "dark"]]) {
    await preview(page, i).screenshot({ path: join(SHOTS, `ready-${w}-${theme}.png`) });
  }
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  check(overflow <= 0, `${w}px: the ready screen clips nothing (overflow ${overflow})`);
  for (const i of [0, 1]) {
    await preview(page, i).getByRole("button", { name: "Start recording" }).click();
    await waitPhase(page, "recording", i);
  }
  await sleep(2500);
  for (const [i, theme] of [[0, "light"], [1, "dark"]]) await preview(page, i).screenshot({ path: join(SHOTS, `recording-${w}-${theme}.png`) });
  const overflow2 = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  check(overflow2 <= 0, `${w}px: the recording screen clips nothing (overflow ${overflow2})`);
  // The three screens after Stop (static: the same markup the upload screen shows).
  const after = page.locator("[data-recording-screen]");
  const names = ["transcribing", "failed", "not_saved"];
  for (let k = 0; k < 6; k++) {
    await after.nth(k).scrollIntoViewIfNeeded();
    await after.nth(k).screenshot({ path: join(SHOTS, `after-${names[k % 3]}-${w}-${k < 3 ? "light" : "dark"}.png`) });
  }
  const overflow3 = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  check(overflow3 <= 0, `${w}px: the screens after Stop clip nothing (overflow ${overflow3})`);
  await browser.close();
}
{
  const { browser, page } = await launch(0.001, { viewport: { width: 390, height: 844 } });
  await preview(page, 0).scrollIntoViewIfNeeded();
  for (const i of [0, 1]) {
    await waitPhase(page, "ready", i);
    await preview(page, i).getByRole("button", { name: "Start recording" }).click();
  }
  await sleep(9000);
  for (const [i, theme] of [[0, "light"], [1, "dark"]]) await preview(page, i).screenshot({ path: join(SHOTS, `low-390-${theme}.png`) });
  await browser.close();
}
console.log(`  · screenshots in ${SHOTS}`);

if (failures.length) {
  console.error(`\n${failures.length} check(s) failed:\n  - ${failures.join("\n  - ")}`);
  process.exit(1);
}
console.log("\nrecording UI: all checks passed");
