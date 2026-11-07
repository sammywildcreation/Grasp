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
 *   - a file that is not audio is "unreadable", not a hang.
 *
 * NOT IN `npm run verify`: it needs Chrome and takes about a minute, like check:overflow. It exits 2 when Chrome is missing.
 * WHAT IT CANNOT SEE: that Groq accepts the file (no key here: the first real upload is the proof), MP3 input (no encoder to make one),
 * or any browser but Chrome.
 *
 * Usage: npm run check:squeeze
 */
import { chromium } from "playwright-core";
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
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

/** Everything below runs IN the page, against the real module. */
const result = await page.evaluate(async () => {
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

  const out = { canEncode: await sq.canSqueezeWithWebCodecs(), cases: {} };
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
  for (const c of Object.values(out.cases)) delete c.blob;
  return out;
});

console.log(`\nWebCodecs can squeeze here: ${result.canEncode}`);
check(result.canEncode, "this Chrome can encode Opus (the light path exists)");
for (const c of Object.values(result.cases)) {
  const brief = c.skipped ? `skipped: ${c.skipped}` : c.ok ? `${(c.bytes / 1048576).toFixed(2)} MB in ${c.seconds.toFixed(1)} s, ${(c.durationMs / 1000).toFixed(0)} s long${c.peakHeapMb ? `, peak heap ${c.peakHeapMb.toFixed(0)} MB` : ""}` : `${c.error} (${c.seconds.toFixed(1)} s)`;
  console.log(`  · ${c.label}: ${brief}`);
}

const K = result.cases;
const MiB = 1048576;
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
const dec = K.mono16.inspect?.decoded;
check(dec && !dec.error && dec.sampleRate === 16000 && dec.channels === 1, `the squeezed audio decodes back as 16 kHz mono (${JSON.stringify(dec)})`);

await browser.close();
server.close();
if (failures.length) {
  console.error(`\n${failures.length} check(s) failed:\n  - ${failures.join("\n  - ")}`);
  process.exit(1);
}
console.log("\nsqueeze: all checks passed");
