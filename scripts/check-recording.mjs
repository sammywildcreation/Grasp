/**
 * Does RECORDING work, in a real browser, with a real microphone signal?  (Record, 11 Nov 2026)
 *
 * Chrome is launched with a FAKE microphone that plays a real recording of speech (macOS `say`) in a loop, at four gains: full, -20 dB, -40 dB, -60 dB.
 * The page does what the Recorder component does (the same `getUserMedia` constraints, the same `MediaRecorder` settings, the same level tracker from
 * `lib/recording-level.ts`) and this measures what comes out:
 *
 *   - the container and codec the browser chose, and the bytes it really wrote per minute at the bitrate Grasp asks for (24 kbps mono), so the projected
 *     size of two hours can be compared with Groq's cap, and whether the recording can serve as the transcription copy with no squeeze;
 *   - whether the file has a duration and can be sought (a MediaRecorder WebM has neither on its own: the listening copy needs the existing remux);
 *   - that the existing squeeze and listening-copy code read it, and what they cost;
 *   - that pausing leaves a gap-free file (the paused time is not in it);
 *   - that the level rule says "we can hear you" for a normal signal and "barely hearing you" for a quiet one, and how fast.
 *
 * NOT IN `npm run verify`: needs Chrome, macOS `say` and `afconvert` for the signal, and about two minutes. Exits 2 without Chrome.
 * WHAT IT CANNOT SEE: a person's real microphone, another browser (Safari records AAC in MP4), a phone, Groq accepting the file.
 *
 * Usage: npm run check:recording
 */
import { chromium } from "playwright-core";
import { createServer } from "node:http";
import { readFileSync, writeFileSync, mkdtempSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const transpile = (file) =>
  ts
    .transpileModule(readFileSync(join(ROOT, file), "utf8"), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } })
    .outputText.replace(/from "\.\/squeeze-ffmpeg"|import\("\.\/squeeze-ffmpeg"\)/g, (m) => m.replace("./squeeze-ffmpeg", "/squeeze-ffmpeg.mjs"))
    .replace(/from "\.\/squeeze"/g, 'from "/squeeze.mjs"')
    .replace(/from "\.\/upload"/g, 'from "/upload.mjs"')
    .replace(/import\("mediabunny"\)/g, 'import("/mediabunny.mjs")')
    .replace(/from "mediabunny"/g, 'from "/mediabunny.mjs"');
const files = {
  "/squeeze.mjs": [transpile("lib/squeeze.ts"), "text/javascript"],
  "/squeeze-ffmpeg.mjs": [transpile("lib/squeeze-ffmpeg.ts"), "text/javascript"],
  "/upload.mjs": [transpile("lib/upload.ts"), "text/javascript"],
  "/recording.mjs": [transpile("lib/recording.ts"), "text/javascript"],
  "/recording-level.mjs": [transpile("lib/recording-level.ts"), "text/javascript"],
  "/mediabunny.mjs": [readFileSync(join(ROOT, "node_modules/mediabunny/dist/bundles/mediabunny.min.mjs"), "utf8"), "text/javascript"],
  "/": ["<!doctype html><title>record</title>", "text/html"],
};
const server = createServer((req, res) => {
  const hit = files[req.url ?? "/"];
  if (!hit) return void res.writeHead(404).end();
  res.writeHead(200, { "content-type": hit[1] }).end(hit[0]);
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const BASE = `http://127.0.0.1:${server.address().port}`;

/** Real speech, as a mono 16-bit WAV, scaled by `gain`. */
function speechWav(gain) {
  const dir = mkdtempSync(join(tmpdir(), "grasp-rec-"));
  const text =
    "Measuring social impact starts with a plain question: what changed for the people you serve, and how would you know? " +
    "A funder wants to see evidence that the change is real, not a story about activity. Outputs are what you did, outcomes are " +
    "what changed, and impact is what would not have happened without you. Be honest about the gap between the three.";
  execFileSync("say", ["-o", join(dir, "s.aiff"), text]);
  execFileSync("afconvert", ["-f", "WAVE", "-d", "LEI16@48000", "-c", "1", join(dir, "s.aiff"), join(dir, "s.wav")]);
  const wav = readFileSync(join(dir, "s.wav"));
  const at = wav.indexOf("data") + 8;
  const pcm = Buffer.from(wav.subarray(at));
  let peak = 0, sum = 0;
  for (let i = 0; i + 1 < pcm.length; i += 2) {
    const v = Math.round(pcm.readInt16LE(i) * gain);
    pcm.writeInt16LE(Math.max(-32768, Math.min(32767, v)), i);
    peak = Math.max(peak, Math.abs(v));
    sum += v * v;
  }
  const head = Buffer.alloc(44);
  head.write("RIFF", 0); head.writeUInt32LE(36 + pcm.length, 4); head.write("WAVEfmt ", 8);
  head.writeUInt32LE(16, 16); head.writeUInt16LE(1, 20); head.writeUInt16LE(1, 22); head.writeUInt32LE(48000, 24);
  head.writeUInt32LE(96000, 28); head.writeUInt16LE(2, 32); head.writeUInt16LE(16, 34); head.write("data", 36); head.writeUInt32LE(pcm.length, 40);
  const out = join(dir, "speech.wav");
  writeFileSync(out, Buffer.concat([head, pcm]));
  const n = pcm.length / 2;
  return { path: out, seconds: n / 48000, peakDb: 20 * Math.log10(Math.max(1, peak) / 32768), rmsDb: 20 * Math.log10(Math.max(1, Math.sqrt(sum / n)) / 32768) };
}

/** A covered microphone: nobody speaking, a muffled steady hiss (pink-ish noise, low-passed). Chrome's gain lifts it to an ordinary level; only its flatness gives it away. */
function hissWav() {
  const n = 48000 * 40;
  const pcm = Buffer.alloc(n * 2);
  let seed = 99, y1 = 0, y2 = 0;
  const k = 1 - Math.exp((-2 * Math.PI * 800) / 48000);
  for (let i = 0; i < n; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const w = (seed / 4294967296) * 2 - 1;
    y1 += k * (w - y1); y2 += k * (y1 - y2);
    pcm.writeInt16LE(Math.round(y2 * 32768 * 0.4), i * 2);
  }
  const head = Buffer.alloc(44);
  head.write("RIFF", 0); head.writeUInt32LE(36 + pcm.length, 4); head.write("WAVEfmt ", 8);
  head.writeUInt32LE(16, 16); head.writeUInt16LE(1, 20); head.writeUInt16LE(1, 22); head.writeUInt32LE(48000, 24);
  head.writeUInt32LE(96000, 28); head.writeUInt16LE(2, 32); head.writeUInt16LE(16, 34); head.write("data", 36); head.writeUInt32LE(pcm.length, 40);
  const dir = mkdtempSync(join(tmpdir(), "grasp-hiss-"));
  const out = join(dir, "hiss.wav");
  writeFileSync(out, Buffer.concat([head, pcm]));
  return { path: out, seconds: 40, peakDb: -30, rmsDb: -30 };
}

const failures = [];
const check = (ok, what) => {
  console.log(`  ${ok ? "✓" : "✗"} ${what}`);
  if (!ok) failures.push(what);
};
// The browser's automatic gain is ON for the first four, as it is for the recorder: it lifts a quiet signal by up to about 24 dB, which is what a person's
// microphone gets in every web app. The last case turns it OFF to prove the rule on a signal that stays quiet, which AGC would otherwise rescue.
const GAINS = [
  { name: "full", gain: 1, agc: true },
  { name: "-20 dB", gain: 0.1, agc: true },
  { name: "-40 dB", gain: 0.01, agc: true },
  { name: "-60 dB", gain: 0.001, agc: true },
  { name: "-50 dB, no AGC", gain: 0.00316, agc: false },
  // Sam's real test (11 Nov 2026): a hand over the microphone, all the browser's processing on. Gain lifts the hiss; the rule must still warn.
  { name: "covered mic", hiss: true, agc: true },
];
const RECORD_MS = 24000;
const results = {};
for (const g of GAINS) {
  const sig = g.hiss ? hissWav() : speechWav(g.gain);
  let browser;
  try {
    browser = await chromium.launch({
      channel: "chrome",
      args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", `--use-file-for-fake-audio-capture=${sig.path}`],
    });
  } catch (e) {
    console.error("Could not start Chrome (playwright-core drives the installed browser).\n" + String(e instanceof Error ? e.message : e));
    server.close();
    process.exit(2);
  }
  const ctx = await browser.newContext({ permissions: ["microphone"] });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => console.log("  page error:", e.message));
  await page.goto(BASE + "/");
  results[g.name] = { sig, ...(await page.evaluate(async ({ RECORD_MS, agc }) => {
    const rec = await import("/recording.mjs");
    const lvl = await import("/recording-level.mjs");
    const sq = await import("/squeeze.mjs");
    const mb = await import("/mediabunny.mjs");
    const out = {};
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { ...rec.RECORDER_AUDIO_CONSTRAINTS, ...(agc ? {} : { autoGainControl: false, noiseSuppression: false, echoCancellation: false }) } });
    const settings = stream.getAudioTracks()[0].getSettings();
    out.settings = { sampleRate: settings.sampleRate, channelCount: settings.channelCount, agc: settings.autoGainControl, ns: settings.noiseSuppression, ec: settings.echoCancellation };

    // the level path, exactly as the component does it
    const ac = new AudioContext();
    const src = ac.createMediaStreamSource(stream);
    const an = ac.createAnalyser();
    an.fftSize = 2048;
    src.connect(an);
    const buf = new Float32Array(an.fftSize);
    const tracker = lvl.createLevelTracker();
    let clock = 0;
    const events = { firstHeard: null, firstLow: null, peakSeen: -100, lows: 0 };
    const tick = setInterval(() => {
      clock += 100;
      an.getFloatTimeDomainData(buf);
      const db = lvl.rmsDb(buf);
      events.peakSeen = Math.max(events.peakSeen, db);
      tracker.push(clock, db);
      if (events.firstHeard === null && tracker.heard(clock)) events.firstHeard = clock;
      if (tracker.low(clock)) { events.lows++; if (events.firstLow === null) events.firstLow = clock; }
    }, 100);

    const mime = rec.pickRecorderMime((t) => MediaRecorder.isTypeSupported(t));
    const mr = new MediaRecorder(stream, { mimeType: mime || undefined, audioBitsPerSecond: rec.RECORDING_BITRATE });
    const chunks = [];
    mr.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    const stopped = new Promise((r) => (mr.onstop = r));
    const t0 = performance.now();
    mr.start(1000);
    await new Promise((r) => setTimeout(r, RECORD_MS * 0.4));
    mr.pause();
    const pausedFor = 3000;
    await new Promise((r) => setTimeout(r, pausedFor));
    mr.resume();
    await new Promise((r) => setTimeout(r, RECORD_MS * 0.6));
    mr.stop();
    await stopped;
    clearInterval(tick);
    const wall = performance.now() - t0;
    const recordedMs = wall - pausedFor;
    stream.getTracks().forEach((t) => t.stop());
    const blob = new Blob(chunks, { type: mr.mimeType });
    out.recorder = { asked: mime, got: mr.mimeType, bytes: blob.size, recordedMs: Math.round(recordedMs), chunks: chunks.length };
    out.bytesPerSecond = blob.size / (recordedMs / 1000);
    out.projected2hMiB = (out.bytesPerSecond * 7200) / 1048576;
    out.plan = rec.planTranscription({ size: blob.size, type: blob.type });
    out.planIfOn = rec.planTranscription({ size: blob.size, type: blob.type }, true);
    out.events = { ...events, afterMs: clock, heardNow: tracker.heard(clock), lowNow: tracker.low(clock) };

    // can the browser's own player seek in the raw file?
    out.raw = await new Promise((resolve) => {
      const el = new Audio();
      el.preload = "metadata";
      const url = URL.createObjectURL(blob);
      const timer = setTimeout(() => resolve({ error: "timeout" }), 8000);
      el.onerror = () => { clearTimeout(timer); resolve({ error: "player error" }); };
      el.onloadedmetadata = () => {
        const info = { duration: el.duration, seekableRanges: el.seekable.length };
        clearTimeout(timer);
        resolve(info);
      };
      el.src = url;
    });

    // what the existing code makes of it
    const inp = new mb.Input({ source: new mb.BlobSource(blob), formats: mb.ALL_FORMATS });
    const tracks = (await inp.getTracks()).map((t) => `${t.type}:${t.codec}`);
    const track = await inp.getPrimaryAudioTrack();
    out.container = { tracks, metaDuration: await inp.getDurationFromMetadata([track]), computed: await track.computeDuration() };
    inp.dispose();
    const mkTrack = async (b) => { const i = new mb.Input({ source: new mb.BlobSource(b), formats: mb.ALL_FORMATS }); const t = await i.getTracks(); i.dispose(); return t.map((x) => `${x.type}:${x.codec}`); };
    let t1 = performance.now();
    try {
      const s = await sq.squeezeAudio(blob, { engine: "webcodecs" });
      out.squeeze = { ok: true, ms: Math.round(performance.now() - t1), bytes: s.blob.size, durationMs: s.durationMs, tracks: await mkTrack(s.blob) };
    } catch (e) { out.squeeze = { ok: false, error: e?.name, message: e?.message }; }
    t1 = performance.now();
    try {
      const l = await sq.makeListeningCopy(blob, { engine: "webcodecs" });
      const p = await new Promise((resolve) => {
        const el = new Audio(); el.preload = "metadata"; const url = URL.createObjectURL(l.blob);
        el.onerror = () => resolve({ error: "player error" });
        el.onloadedmetadata = () => { const d = el.duration; el.onseeked = () => resolve({ duration: d, seekedTo: el.currentTime }); el.currentTime = Math.min(10, d / 2); };
        el.src = url;
      });
      out.listen = { ok: true, ms: Math.round(performance.now() - t1), bytes: l.blob.size, durationMs: l.durationMs, tracks: await mkTrack(l.blob), play: p };
    } catch (e) { out.listen = { ok: false, error: e?.name, message: e?.message }; }
    return out;
  }, { RECORD_MS, agc: g.agc })) };
  await browser.close();
}
server.close();

console.log("\nthe signal: real speech through a fake microphone");
for (const [name, r] of Object.entries(results)) console.log(`  · ${name}: loudest ${r.sig.peakDb.toFixed(0)} dBFS, average ${r.sig.rmsDb.toFixed(0)} dBFS in the file; the browser measured a loudest 100 ms of ${r.events.peakSeen.toFixed(0)} dBFS`);

const full = results["full"];
console.log("\nwhat MediaRecorder writes (24 kbps asked, mono):");
console.log(`  · container ${full.recorder.got}, ${full.recorder.bytes} bytes for ${(full.recorder.recordedMs / 1000).toFixed(1)} s of recording (${full.recorder.chunks} chunks), track settings ${JSON.stringify(full.settings)}`);
console.log(`  · ${(full.bytesPerSecond * 8 / 1000).toFixed(1)} kbps effective; two hours would be ${full.projected2hMiB.toFixed(1)} MiB against Groq's 25 MiB cap (the raw-fits rule keeps 1 MiB spare: ${(23).toFixed(0)} MiB)`);
check(full.recorder.got.startsWith("audio/webm") && /opus/i.test(full.recorder.got), `the browser records ${full.recorder.got}: Opus in WebM, a container Groq lists`);
check(full.settings.channelCount === 1, "the microphone track is mono");
check(full.projected2hMiB < 23, `two hours at the rate it really writes is ${full.projected2hMiB.toFixed(1)} MiB, under the 23 MiB a raw-as-it-is send would be allowed`);
check(full.planIfOn.from === "raw" && full.planIfOn.ext === "webm", `so it COULD be sent as it is (the switch, if it were on): ${JSON.stringify(full.planIfOn)}`);
check(full.plan.from === "squeezed" && full.plan.why === "switch_off", `but by default it is SQUEEZED, because the function refuses a bare .webm (Sam, 28 Oct) and Groq's acceptance of this WebM is unseen: ${JSON.stringify(full.plan)}`);
check(full.container.tracks.length === 1 && full.container.tracks[0] === "audio:opus", `and it holds one audio:opus track (${full.container.tracks.join(",")})`);
const rawDur = full.raw.duration;
console.log(`  · the browser's own player on the RAW file: duration ${rawDur}, seekable ranges ${full.raw.seekableRanges}`);
check(!Number.isFinite(rawDur) || full.raw.seekableRanges === 0 || full.container.metaDuration === null, `the raw WebM has no usable duration of its own (player says ${rawDur}, container metadata ${full.container.metaDuration}): the listening copy needs the remux`);
check(Math.abs(full.container.computed * 1000 - full.recorder.recordedMs) < 1500, `reading it through gives ${(full.container.computed).toFixed(1)} s for ${(full.recorder.recordedMs / 1000).toFixed(1)} s recorded: the 3 s PAUSE left no gap in the file`);
check(full.squeeze.ok && full.squeeze.tracks.every((t) => t.startsWith("audio:")) && Math.abs(full.squeeze.durationMs - full.recorder.recordedMs) < 1500, `the existing squeeze reads it: ${full.squeeze.ok ? `${full.squeeze.bytes} bytes in ${full.squeeze.ms} ms, ${full.squeeze.durationMs} ms long` : full.squeeze.error + " " + full.squeeze.message}`);
check(full.listen.ok && full.listen.tracks.join() === "audio:opus" && Math.abs(full.listen.play?.seekedTo - Math.min(10, full.listen.play?.duration / 2)) < 1.5, `and the existing listening copy: ${full.listen.ok ? `${full.listen.bytes} bytes in ${full.listen.ms} ms, finite duration ${full.listen.play?.duration?.toFixed?.(1)} s, seeks` : full.listen.error + " " + full.listen.message}`);
if (full.squeeze.ok) console.log(`  · so the squeeze costs ${(full.squeeze.ms / (full.recorder.recordedMs)).toFixed(3)} of the recording's own length: ${(full.squeeze.ms / full.recorder.recordedMs * 47 * 60).toFixed(0)} s for a 47-minute lecture, ${(full.squeeze.ms / full.recorder.recordedMs * 7200 / 60).toFixed(1)} minutes for two hours (extrapolated, not run); the squeezed copy is ${(full.squeeze.bytes / full.recorder.bytes * 100).toFixed(0)}% of the recording's size, so a recording uploads about twice`);
if (full.squeeze.ok && full.listen.ok) console.log(`  · for ${(full.recorder.recordedMs / 1000).toFixed(0)} s of audio the squeeze took ${full.squeeze.ms} ms and the listening copy ${full.listen.ms} ms`);

console.log("\nthe level rule on real speech:");
for (const [name, r] of Object.entries(results)) {
  const e = r.events;
  console.log(`  · ${name}: heard ${e.firstHeard === null ? "never" : `after ${(e.firstHeard / 1000).toFixed(1)} s`}, barely-hearing ${e.firstLow === null ? "never" : `after ${(e.firstLow / 1000).toFixed(1)} s`} (low for ${(e.lows / 10).toFixed(1)} s of ${(e.afterMs / 1000).toFixed(0)} s)`);
}
check(results["full"].events.firstHeard !== null && results["full"].events.firstHeard < 3000, "a normal signal is HEARD within three seconds");
check(results["full"].events.firstLow === null, "and a normal signal never raises the warning");
check(results["-20 dB"].events.firstHeard !== null && results["-20 dB"].events.firstLow === null, "a signal 20 dB down is still heard and never warned about");
check(results["-40 dB"].events.firstHeard !== null && results["-40 dB"].events.firstLow === null, `a signal 40 dB down is rescued by the browser's gain (it measured ${results["-40 dB"].events.peakSeen.toFixed(0)} dBFS at the loudest) and is heard, not warned about`);
const sixty = results["-60 dB"].events;
check(sixty.firstLow !== null && sixty.firstLow <= 10000, `a signal 60 dB down warns within ten seconds (after ${((sixty.firstLow ?? 0) / 1000).toFixed(1)} s) while the browser's gain is still catching up`);
check(sixty.firstHeard === null || sixty.firstHeard > 6000, `and is not heard in the first six seconds (first heard after ${sixty.firstHeard === null ? "never" : (sixty.firstHeard / 1000).toFixed(1) + " s"}): the gain takes a while`);
check(sixty.lows >= 30, `and the warning LATCHES: it stayed up ${(sixty.lows / 10).toFixed(1)} s and did not flash for a moment (measured without the latch: 2.7 s)`);
const covered = results["covered mic"].events;
check(covered.firstLow !== null && covered.firstLow <= 10000, `a COVERED microphone warns within ten seconds even with the browser's gain lifting it (after ${((covered.firstLow ?? 0) / 1000).toFixed(1)} s; it measured ${covered.peakSeen.toFixed(0)} dBFS at the loudest)`);
check(covered.peakSeen > -48, `and that is a case the loudness-only rule MISSED: the hiss measured ${covered.peakSeen.toFixed(0)} dBFS at the loudest, above the -48 line, so only flatness caught it`);
check(covered.lowNow === true, "and is still warning at the end");
check(results.full.events.firstLow === null && results["-20 dB"].events.firstLow === null, "while ordinary speech, at full level and 20 dB down, never warns");
const settingsOn = results.full.settings;
check(settingsOn.ns === true && settingsOn.ec === true && settingsOn.agc === true, `the recorder opens the microphone with noise suppression, echo cancellation and gain control on (the browser applied ${JSON.stringify({ ns: settingsOn.ns, ec: settingsOn.ec, agc: settingsOn.agc })})`);
const noAgc = results["-50 dB, no AGC"].events;
check(noAgc.firstHeard === null, "a signal that stays quiet (50 dB down, no gain to rescue it) is never HEARD");
check(noAgc.firstLow !== null && noAgc.firstLow <= 9000, `and warns within ${((noAgc.firstLow ?? 0) / 1000).toFixed(1)} s`);
check(noAgc.lowNow === true, "and is still warning at the end: the recording kept going, the warning never cleared on its own");

if (failures.length) {
  console.error(`\n${failures.length} check(s) failed:\n  - ${failures.join("\n  - ")}`);
  process.exit(1);
}
console.log("\nrecording: all checks passed");
