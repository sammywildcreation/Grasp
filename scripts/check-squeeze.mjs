/**
 * Does squeezing really work, in a real browser, at the size that matters?
 *
 * `lib/squeeze.ts` runs on the browser's own audio decoders and encoder (WebCodecs) and cannot run under node, so unit tests can only
 * cover its arithmetic and its words. This drives the Chrome already on the machine through playwright-core (no browser download)
 * and runs the REAL module on REAL encoders:
 *
 *   - a TWO-HOUR input squeezes to a file under Groq's 25 MB cap, with the right length, an Ogg/Opus header and audio that decodes;
 *   - memory stays bounded while it does (the point of decoding in slices: a two-hour file must not exhaust a phone);
 *   - progress is real: it starts near zero, never goes backwards and ends at one;
 *   - a file just over two hours is refused in a moment, before any work;
 *   - several inputs (WAV mono and stereo at 44.1 kHz, AAC in M4A when this Chrome can write it) all come out as mono 16 kHz Opus;
 *   - a file that is not audio is "unreadable", not a hang;
 *   - THE LISTENING COPY (9 Nov 2026): a two-hour input makes a WebM/Opus file well under the 50 MB storage limit, and Chrome's own <audio>
 *     element PLAYS it and SEEKS in it (a WebM with no duration or no cues would play and not seek);
 *   - the answer to "could one file serve both transcription and playback?": the real size of two hours at the bitrates around Groq's cap;
 *   - a browser without WebCodecs is refused with the BROWSER's error before any work, and the heavy path stays proved while it is off.
 *
 * Set SQUEEZE_SAMPLES_DIR to also write real-speech samples (macOS `say`) at each bitrate, for a person to listen to.
 *
 * NOT IN `npm run verify`: it needs Chrome and takes about a minute, like check:overflow. It exits 2 when Chrome is missing.
 * WHAT IT CANNOT SEE: that Groq accepts the file (no key here: the first real upload is the proof), MP3 input (no encoder to make one),
 * or any browser but Chrome.
 *
 * Usage: npm run check:squeeze
 */
import { chromium } from "playwright-core";
import { createServer } from "node:http";
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync } from "node:fs";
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
    .replace(/import\("mediabunny"\)/g, 'import("/mediabunny.mjs")')
    .replace(/from "mediabunny"/g, 'from "/mediabunny.mjs"');

const files = {
  "/squeeze.mjs": [transpile("lib/squeeze.ts"), "text/javascript"],
  "/squeeze-ffmpeg.mjs": [transpile("lib/squeeze-ffmpeg.ts"), "text/javascript"],
  "/mediabunny.mjs": [readFileSync(join(ROOT, "node_modules/mediabunny/dist/bundles/mediabunny.min.mjs"), "utf8"), "text/javascript"],
  "/": ["<!doctype html><title>squeeze</title>", "text/html"],
};
const server = createServer((req, res) => {
  const hit = files[req.url ?? "/"];
  if (!hit) return void res.writeHead(404).end();
  res.writeHead(200, { "content-type": hit[1] }).end(hit[0]);
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const BASE = `http://127.0.0.1:${server.address().port}`;

let browser;
try {
  browser = await chromium.launch({ channel: "chrome" });
} catch (e) {
  console.error("Could not start Chrome (playwright-core drives the installed browser).\n" + String(e instanceof Error ? e.message : e));
  server.close();
  process.exit(2);
}
const page = await (await browser.newContext()).newPage();
page.on("pageerror", (e) => console.log("  page error:", e.message));
await page.goto(BASE + "/");

const failures = [];
const check = (ok, what) => {
  console.log(`  ${ok ? "✓" : "✗"} ${what}`);
  if (!ok) failures.push(what);
};

/** Real speech, when this machine can make some (macOS `say` and `afconvert`): synthetic tones say little about an Opus encoder. */
function realSpeechWav() {
  try {
    const dir = mkdtempSync(join(tmpdir(), "grasp-say-"));
    const text =
      "Measuring social impact starts with a plain question: what changed for the people you serve, and how would you know? " +
      "A funder wants to see evidence that the change is real, not a story about activity. Outputs are what you did, outcomes are " +
      "what changed, and impact is what would not have happened without you. Be honest about the gap between the three.";
    execFileSync("say", ["-o", join(dir, "s.aiff"), text]);
    execFileSync("afconvert", ["-f", "WAVE", "-d", "LEI16@22050", "-c", "1", join(dir, "s.aiff"), join(dir, "s.wav")]);
    return [...readFileSync(join(dir, "s.wav"))];
  } catch {
    return null;
  }
}
const speechBytes = realSpeechWav();

/** Everything below runs IN the page, against the real module. */
const result = await page.evaluate(async (speechBytes) => {
  const sq = await import("/squeeze.mjs");

  /* ---- synthetic speech-like audio: harmonics with a wandering pitch, syllable-rate amplitude and some noise ---- */
  function speechSamples(seconds, rate, channels = 1) {
    const n = Math.floor(seconds * rate);
    const out = new Int16Array(n * channels);
    let phase = 0;
    for (let i = 0; i < n; i++) {
      const t = i / rate;
      const f0 = 110 + 40 * Math.sin(t * 1.3) + 25 * Math.sin(t * 4.1);
      phase += (2 * Math.PI * f0) / rate;
      const syll = Math.max(0, Math.sin(t * 2 * Math.PI * 3.7)) ** 0.7;
      let v = 0;
      for (let h = 1; h <= 12; h++) v += Math.sin(h * phase) / h;
      v = (v * 0.35 * syll + (Math.random() - 0.5) * 0.02) * 0.9;
      const s = Math.max(-1, Math.min(1, v)) * 32767;
      for (let c = 0; c < channels; c++) out[i * channels + c] = s;
    }
    return out;
  }
  function wavHeader(dataBytes, rate, channels) {
    const b = new ArrayBuffer(44);
    const v = new DataView(b);
    const w = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
    w(0, "RIFF"); v.setUint32(4, 36 + dataBytes, true); w(8, "WAVE"); w(12, "fmt ");
    v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, channels, true);
    v.setUint32(24, rate, true); v.setUint32(28, rate * channels * 2, true); v.setUint16(32, channels * 2, true); v.setUint16(34, 16, true);
    w(36, "data"); v.setUint32(40, dataBytes, true);
    return b;
  }
  /** A WAV of `seconds`, made of one synthetic stretch repeated by REFERENCE, so a two-hour file costs a few megabytes to build. */
  function wav(seconds, rate, channels = 1, stretch = 10) {
    const one = speechSamples(stretch, rate, channels);
    const reps = Math.ceil(seconds / stretch);
    const bytesPer = one.byteLength;
    const total = Math.round(seconds * rate) * channels * 2;
    const parts = [wavHeader(total, rate, channels)];
    let left = total;
    for (let i = 0; i < reps && left > 0; i++) {
      const take = Math.min(bytesPer, left);
      parts.push(take === bytesPer ? one : one.slice(0, take / 2));
      left -= take;
    }
    return new Blob(parts, { type: "audio/wav" });
  }

  const run = async (label, blob, extra = {}) => {
    const progress = [];
    let peak = 0;
    const t0 = performance.now();
    const sampler = setInterval(() => {
      const m = performance.memory?.usedJSHeapSize;
      if (m) peak = Math.max(peak, m);
    }, 250);
    try {
      const r = await sq.squeezeAudio(blob, { onProgress: (p) => progress.push(p), engine: "webcodecs", ...extra });
      return { label, ok: true, bytes: r.blob.size, durationMs: r.durationMs, engine: r.engine, progress, seconds: (performance.now() - t0) / 1000, peakHeapMb: peak / 1048576, blob: r.blob };
    } catch (e) {
      return { label, ok: false, error: e?.name ?? String(e), message: e?.message, seconds: (performance.now() - t0) / 1000, progress };
    } finally {
      clearInterval(sampler);
    }
  };

  const out = { canEncode: await sq.canSqueezeWithWebCodecs(), canOpen: await sq.canOpenAudioHere(), cases: {} };
  out.flag = sq.FFMPEG_FALLBACK_ENABLED;
  out.estimates = { listen2h: sq.estimateListeningBytes(2 * 3600 * 1000), twoHours: sq.estimateSqueezedBytes(2 * 3600 * 1000) };
  out.cases.mono16 = await run("30 s wav 16k mono", wav(30, 16000, 1));
  out.cases.stereo44 = await run("30 s wav 44.1k stereo", wav(30, 44100, 2));

  // AAC in M4A, when this Chrome can write it: a different decoder and container, made by the same library.
  try {
    const mb = await import("/mediabunny.mjs");
    if (await mb.canEncodeAudio("aac", { numberOfChannels: 1, sampleRate: 44100, bitrate: 64000 })) {
      const src = wav(20, 44100, 1);
      const input = new mb.Input({ source: new mb.BlobSource(src), formats: mb.ALL_FORMATS });
      const output = new mb.Output({ format: new mb.Mp4OutputFormat(), target: new mb.BufferTarget() });
      const conv = await mb.Conversion.init({ input, output, showWarnings: false, audio: { codec: "aac", bitrate: 64000 } });
      await conv.execute();
      out.cases.m4a = await run("20 s m4a (aac)", new Blob([output.target.buffer], { type: "audio/mp4" }));
    } else out.cases.m4a = { label: "m4a", skipped: "this Chrome cannot encode AAC to make a test file" };
  } catch (e) {
    out.cases.m4a = { label: "m4a", skipped: String(e) };
  }

  // The squeezed output, squeezed again: Ogg/Opus is also an input format a reader may bring.
  if (out.cases.mono16.ok) out.cases.reogg = await run("30 s ogg/opus again", out.cases.mono16.blob);

  // The HEAVY path (ffmpeg in WebAssembly), forced: what a browser without WebCodecs would get. The one-time download is real, so this
  // takes longer, and the 10-minute run is what the speed in CLAUDE.md is measured from.
  out.cases.ffmpeg60 = await run("60 s wav, ffmpeg", wav(60, 44100, 2), { engine: "ffmpeg" });
  out.cases.ffmpeg600 = await run("10 min wav 16k, ffmpeg", wav(600, 16000, 1), { engine: "ffmpeg" });
  out.cases.ffmpegTooLong = await run("2 h + 1 min wav, ffmpeg", wav(2 * 3600 + 60, 16000, 1), { engine: "ffmpeg" });
  out.cases.ffmpegNotAudio = await run("random bytes, ffmpeg", new Blob([crypto.getRandomValues(new Uint8Array(50000))], { type: "audio/mpeg" }), { engine: "ffmpeg" });

  out.cases.notAudio = await run("random bytes", new Blob([crypto.getRandomValues(new Uint8Array(50000))], { type: "audio/mpeg" }));
  out.cases.tooLong = await run("2 h + 1 min wav", wav(2 * 3600 + 60, 16000, 1));
  out.cases.twoHours = await run("2 h wav 16k mono", wav(2 * 3600, 16000, 1));

  /* ---- the LISTENING copy: WebM/Opus for the player ---- */
  const listen = (label, blob, profile = sq.LISTEN) => run(label, blob, { profile });
  out.cases.listen30 = await listen("30 s listening copy", wav(30, 44100, 2));
  out.cases.listen2h = await listen("2 h listening copy", wav(2 * 3600, 16000, 1));
  out.cases.listenTooLong = await listen("2 h + 1 min listening copy", wav(2 * 3600 + 60, 16000, 1));
  // Could ONE file serve both? Two real hours at the bitrates either side of Groq's cap (28.3 kbps).
  out.cases.at24 = await listen("2 h at 24 kbps (the transcription rate, in WebM)", wav(2 * 3600, 16000, 1), { ...sq.LISTEN, bitrate: 24000 });
  out.cases.at32 = await listen("2 h at 32 kbps (the first choice, refused)", wav(2 * 3600, 16000, 1), { ...sq.LISTEN, bitrate: 32000 });

  // Real speech at each bitrate, for the effective rate (VBR follows the content) and, with SQUEEZE_SAMPLES_DIR, for a person's ears.
  if (speechBytes) {
    const sp = new Blob([new Uint8Array(speechBytes)], { type: "audio/wav" });
    out.speech = {};
    for (const [key, profile] of [["transcription", sq.SQUEEZE], ["k24", { ...sq.LISTEN, bitrate: 24000 }], ["k28", sq.LISTEN], ["k32", { ...sq.LISTEN, bitrate: 32000 }]]) {
      const r = await run(`speech ${key}`, sp, { profile });
      out.speech[key] = r.ok ? { bytes: r.bytes, durationMs: r.durationMs, kbps: (r.bytes * 8) / (r.durationMs / 1000) / 1000, extension: profile.extension, b64: await new Promise((res) => { const f = new FileReader(); f.onload = () => res(String(f.result).split(",")[1]); f.readAsDataURL(r.blob); }) } : { error: r.error };
    }
  }

  // The gate for a browser with no WebCodecs: remove it for a moment and ask. The BROWSER is what is refused, before any work.
  {
    const enc = globalThis.AudioEncoder;
    const dec = globalThis.AudioDecoder;
    try {
      delete globalThis.AudioEncoder;
      delete globalThis.AudioDecoder;
      const t0 = performance.now();
      const open = await sq.canOpenAudioHere();
      let error = null;
      try {
        await sq.squeezeAudio(wav(5, 16000, 1));
      } catch (e) {
        error = e?.name;
      }
      out.noWebCodecs = { open, error, seconds: (performance.now() - t0) / 1000, message: sq.squeezeErrorMessage(new sq.UnsupportedBrowserError()) };
    } finally {
      globalThis.AudioEncoder = enc;
      globalThis.AudioDecoder = dec;
    }
  }

  // What the browser itself makes of the squeezed file.
  const decodable = async (c) => {
    if (!c?.ok) return null;
    const head = new Uint8Array(await c.blob.slice(0, 64).arrayBuffer());
    const text = new TextDecoder("latin1").decode(head);
    let decoded = null;
    try {
      const ctx = new OfflineAudioContext(1, 16000, 16000);
      const a = await ctx.decodeAudioData((await c.blob.slice(0, Math.min(c.blob.size, 3_000_000)).arrayBuffer()));
      decoded = { sampleRate: a.sampleRate, channels: a.numberOfChannels, seconds: a.duration };
    } catch (e) {
      decoded = { error: String(e) };
    }
    return { oggs: text.startsWith("OggS"), opusHead: text.includes("OpusHead"), decoded };
  };
  for (const key of ["mono16", "stereo44", "twoHours"]) out.cases[key].inspect = await decodable(out.cases[key]);

  // The listening copy through Chrome's own <audio>: it must load with a real duration and SEEK.
  const playable = async (c) => {
    if (!c?.ok) return null;
    const head = new Uint8Array(await c.blob.slice(0, 64).arrayBuffer());
    const url = URL.createObjectURL(c.blob);
    const a = new Audio();
    a.preload = "metadata";
    const once = (ev, ms = 20000) => new Promise((res, rej) => { const t = setTimeout(() => rej(new Error("timeout " + ev)), ms); a.addEventListener(ev, () => { clearTimeout(t); res(); }, { once: true }); a.addEventListener("error", () => { clearTimeout(t); rej(new Error("media error " + (a.error?.code ?? "?"))); }, { once: true }); });
    try {
      a.src = url;
      await once("loadedmetadata");
      const duration = a.duration;
      const seekTo = Math.min(duration / 2, 600);
      const seeked = once("seeked");
      a.currentTime = seekTo;
      await seeked;
      return { ebml: head[0] === 0x1a && head[1] === 0x45 && head[2] === 0xdf && head[3] === 0xa3, duration, seekedTo: a.currentTime, wanted: seekTo, canPlay: a.canPlayType("audio/webm; codecs=opus") };
    } catch (e) {
      return { error: String(e) };
    } finally {
      URL.revokeObjectURL(url);
    }
  };
  out.cases.listen30.play = await playable(out.cases.listen30);
  out.cases.listen2h.play = await playable(out.cases.listen2h);
  for (const c of Object.values(out.cases)) delete c.blob;
  return out;
}, speechBytes);

console.log(`\nWebCodecs can squeeze here: ${result.canEncode}`);
check(result.canEncode, "this Chrome can encode Opus (the light path exists)");
for (const c of Object.values(result.cases)) {
  const brief = c.skipped ? `skipped: ${c.skipped}` : c.ok ? `${(c.bytes / 1048576).toFixed(2)} MB in ${c.seconds.toFixed(1)} s, ${(c.durationMs / 1000).toFixed(0)} s long${c.peakHeapMb ? `, peak heap ${c.peakHeapMb.toFixed(0)} MB` : ""}` : `${c.error} (${c.seconds.toFixed(1)} s)`;
  console.log(`  · ${c.label}: ${brief}`);
}

const K = result.cases;
const MiB = 1048576;
// The module's own estimate, read back from the page: a budget that sits below a real encode is a budget that lies.
const sq_estimate_ok = (K) => (result.estimates?.listen2h ?? Infinity) >= K.listen2h.bytes && (result.estimates?.twoHours ?? Infinity) >= K.twoHours.bytes;
check(K.twoHours.ok, "two hours squeezes");
if (K.twoHours.ok) {
  check(K.twoHours.bytes < 25 * MiB, `the two-hour output is ${(K.twoHours.bytes / MiB).toFixed(2)} MB, under Groq's 25 MB`);
  check(Math.abs(K.twoHours.durationMs - 7_200_000) < 2000, "and it is two hours long");
  check(K.twoHours.inspect?.oggs && K.twoHours.inspect?.opusHead, "in an Ogg container holding Opus");
  check(K.twoHours.peakHeapMb === 0 || K.twoHours.peakHeapMb < 400, `memory stays bounded (peak JS heap ${K.twoHours.peakHeapMb.toFixed(0)} MB for a 230 MB input)`);
  const p = K.twoHours.progress;
  check(p.length > 20 && p.every((x, i) => i === 0 || x >= p[i - 1]) && p[p.length - 1] === 1 && p[0] < 0.2, `progress is real: ${p.length} updates, from ${p[0]?.toFixed(3)}, never backwards, ends at 1`);
}
check(!K.tooLong.ok && K.tooLong.error === "TooLongError" && K.tooLong.seconds < 5, `two hours and a minute is refused as too long in ${K.tooLong.seconds.toFixed(1)} s, before any work`);
check(!K.notAudio.ok && K.notAudio.error === "UnreadableError", "a file that is not audio is unreadable, not a hang");
for (const key of ["ffmpeg60", "ffmpeg600"]) {
  const c = K[key];
  check(c.ok && c.engine === "ffmpeg" && c.bytes > 1000, `${c.label}: squeezes on the heavy path`);
  if (c.ok) {
    const p = c.progress;
    check(p.every((x, i) => i === 0 || x >= p[i - 1]) && p[p.length - 1] === 1, `${c.label}: progress is monotonic and ends at 1 (${p.length} updates; the first quarter is the one-time download)`);
  }
}
if (K.ffmpeg600.ok) check(Math.abs(K.ffmpeg600.durationMs - 600_000) < 2000 && K.ffmpeg600.bytes < 3 * MiB, `the heavy path's ten minutes is ${(K.ffmpeg600.bytes / MiB).toFixed(2)} MB and ten minutes long`);
check(!K.ffmpegTooLong.ok && K.ffmpegTooLong.error === "TooLongError", `the heavy path refuses two hours and a minute as too long (in ${K.ffmpegTooLong.seconds.toFixed(1)} s, after the one-time download)`);
check(!K.ffmpegNotAudio.ok && K.ffmpegNotAudio.error === "UnreadableError", "the heavy path says a file that is not audio is unreadable");
for (const key of ["mono16", "stereo44", "m4a", "reogg"]) {
  const c = K[key];
  if (!c || c.skipped) continue;
  check(c.ok && c.bytes > 1000, `${c.label} squeezes`);
}
/* ---- the listening copy ---- */
const STORAGE_LIMIT = 50 * MiB;
check(K.listen2h.ok, "two hours makes a listening copy");
if (K.listen2h.ok) {
  const mb = K.listen2h.bytes / MiB;
  check(K.listen2h.bytes < STORAGE_LIMIT * 0.6, `the two-hour listening copy is ${mb.toFixed(1)} MB, ${((K.listen2h.bytes / STORAGE_LIMIT) * 100).toFixed(0)}% of the 50 MB storage limit (the bar is under 60%)`);
  check(Math.abs(K.listen2h.durationMs - 7_200_000) < 2000, "and it is two hours long");
  check(K.listen2h.play?.ebml === true, "a WebM (EBML) container");
  check(K.listen2h.play && !K.listen2h.play.error && Number.isFinite(K.listen2h.play.duration) && Math.abs(K.listen2h.play.duration - 7200) < 5, `Chrome's <audio> loads it with a real duration (${K.listen2h.play?.duration?.toFixed?.(1)} s)`);
  check(K.listen2h.play && !K.listen2h.play.error && Math.abs(K.listen2h.play.seekedTo - K.listen2h.play.wanted) < 2, `and SEEKS in it (asked for ${K.listen2h.play?.wanted?.toFixed?.(0)} s, landed at ${K.listen2h.play?.seekedTo?.toFixed?.(1)} s)`);
}
check(K.listen30.ok && K.listen30.play && !K.listen30.play.error && Number.isFinite(K.listen30.play.duration), "a short listening copy loads and has a duration too");
check(!K.listenTooLong.ok && K.listenTooLong.error === "TooLongError", "the listening copy refuses two hours and a minute as the other one does");
console.log("\nCOULD ONE FILE SERVE BOTH (real encodes of two hours in WebM; Groq's cap is 25 MiB):");
for (const key of ["at24", "listen2h", "at32"]) {
  const c = K[key];
  if (c?.ok) console.log(`  · ${c.label}: ${(c.bytes / MiB).toFixed(2)} MB ${c.bytes < 25 * MiB ? "(fits Groq)" : "(over Groq)"}`);
}
if (K.at24.ok) check(K.at24.bytes < 25 * MiB, "24 kbps for two hours fits Groq's cap");
if (K.listen2h.ok) check(K.listen2h.bytes >= 25 * MiB, `28 kbps (the listening rate) for two hours is OVER Groq's cap (${(K.listen2h.bytes / MiB).toFixed(2)} MB, by ${(((K.listen2h.bytes / MiB) / 25 - 1) * 100).toFixed(0)}%): one file at the listening rate could not serve both`);
if (K.listen2h.ok) check(sq_estimate_ok(K), "the estimate is never below the real encode");
if (result.speech) {
  console.log("\nreal speech (macOS say), the effective rate of each:");
  for (const [k, v] of Object.entries(result.speech)) console.log(`  · ${k}: ${v.error ?? `${v.kbps.toFixed(1)} kbps effective, ${(v.bytes / 1024).toFixed(0)} KB, ${(v.durationMs / 1000).toFixed(1)} s`}`);
  const dir = process.env.SQUEEZE_SAMPLES_DIR;
  if (dir) {
    mkdirSync(dir, { recursive: true });
    for (const [k, v] of Object.entries(result.speech)) if (v.b64) writeFileSync(join(dir, `speech-${k}.${v.extension}`), Buffer.from(v.b64, "base64"));
    console.log(`  samples written to ${dir}`);
  }
} else console.log("\n(no macOS `say`: real-speech rates skipped)");

/* ---- the gate: a browser with no WebCodecs ---- */
check(result.flag === false, "the heavy path is OFF (FFMPEG_FALLBACK_ENABLED is false)");
check(result.noWebCodecs?.open === false && result.noWebCodecs?.error === "UnsupportedBrowserError", `without WebCodecs the early question says no and the squeezer throws UnsupportedBrowserError (in ${result.noWebCodecs?.seconds?.toFixed?.(2)} s, no work done)`);
check(result.noWebCodecs?.message === "Grasp can't open audio in this browser. Try Chrome, Edge or Safari.", "and the sentence blames the browser");
check(result.canOpen === true, "and in THIS Chrome the early question says yes");

const dec = K.mono16.inspect?.decoded;
check(dec && !dec.error && dec.sampleRate === 16000 && dec.channels === 1, `the squeezed audio decodes back as 16 kHz mono (${JSON.stringify(dec)})`);

await browser.close();
server.close();
if (failures.length) {
  console.error(`\n${failures.length} check(s) failed:\n  - ${failures.join("\n  - ")}`);
  process.exit(1);
}
console.log("\nsqueeze: all checks passed");
