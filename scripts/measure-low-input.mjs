/**
 * What does the browser's own audio processing do to the cases a "barely hearing you" warning has to tell apart?  (Record, 11 Nov 2026)
 *
 * The first rule was tuned on speech scaled down in a file, and passed. Sam then covered his microphone with his hand and no warning appeared: Chrome's automatic
 * gain winds a quiet signal back UP (a covered mic's noise floor is lifted to an ordinary level), so a rule that asks "is it loud enough?" is answered "yes" by a mic
 * that hears nothing. This measures the REAL series (100 ms levels and the share of energy above 2 kHz) that come out of Chrome's pipeline, for the situations Sam named,
 * under the capture settings the app now uses, and writes them to a file so candidate rules can be judged against what Chrome really does and not against a guess.
 *
 * The signals are real speech (macOS `say`) with the situation applied to it, 45 s each:
 *   normal        speech, a quiet room                                   (must NOT warn)
 *   noisy_close   speech, close, in a loud room (-38 dBFS pink noise)    (must NOT warn: the noisy room Sam recorded in, which Groq handled)
 *   covered_talk  speech through a hand over the mic: -34 dB, low-passed (must warn)
 *   covered_quiet nobody speaking, a hand over the mic: muffled room     (must warn)
 *   across_room   speech from across a room: -34 dB over -48 dB noise    (must warn: the transcript will be mostly gaps)
 *   quiet_close   a very quiet speaker, close, a quiet room: -34 dB      (must NOT warn: clean speech the gain can rescue)
 *   empty_room    nobody speaking, mic uncovered, a quiet room           (a flat signal: warns, and that is a known limit)
 *
 * Usage: node scripts/measure-low-input.mjs [out.json]      Needs Chrome, macOS `say` and `afconvert`, and a running server (BASE_URL).
 */
import { chromium } from "playwright-core";
import { readFileSync, writeFileSync, mkdtempSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const OUT = process.argv[2] ?? join(tmpdir(), "grasp-low-input-series.json");
const RATE = 48000;
const SECONDS = 45;

const dir = mkdtempSync(join(tmpdir(), "grasp-low-"));
execFileSync("say", ["-o", join(dir, "s.aiff"), "Measuring social impact starts with a plain question: what changed for the people you serve, and how would you know? A funder wants to see evidence that the change is real, not a story about activity. Outputs are what you did, outcomes are what changed, and impact is what would not have happened without you. Be honest about the gap between the three, and say what you cannot show."]);
execFileSync("afconvert", ["-f", "WAVE", "-d", `LEI16@${RATE}`, "-c", "1", join(dir, "s.aiff"), join(dir, "s.wav")]);
const wav = readFileSync(join(dir, "s.wav"));
const speechPcm = (() => { const b = wav.subarray(wav.indexOf("data") + 8); const out = new Float32Array(b.length / 2); for (let i = 0; i < out.length; i++) out[i] = b.readInt16LE(i * 2) / 32768; return out; })();

/** Speech looped with a short breath between, to SECONDS long. */
function speechTrack() {
  const out = new Float32Array(RATE * SECONDS);
  const gap = Math.round(RATE * 1.4);
  for (let at = 0; at < out.length; at += speechPcm.length + gap) out.set(speechPcm.subarray(0, Math.min(speechPcm.length, out.length - at)), at);
  return out;
}
let seed = 12345;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296) * 2 - 1;
/** Pink-ish noise (Paul Kellet's filter), scaled to an RMS in dBFS. */
function pink(dB) {
  const n = new Float32Array(RATE * SECONDS);
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
  for (let i = 0; i < n.length; i++) {
    const w = rnd();
    b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852;
    b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
    n[i] = b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362; b6 = w * 0.115926;
  }
  return scaleTo(n, dB);
}
function rmsOf(a) { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * a[i]; return Math.sqrt(s / a.length); }
function scaleTo(a, dB) { const k = Math.pow(10, dB / 20) / (rmsOf(a) || 1); const o = new Float32Array(a.length); for (let i = 0; i < a.length; i++) o[i] = a[i] * k; return o; }
/** Two one-pole low-pass stages: a hand over the mic takes the highs first. */
function lowpass(a, fc) {
  const k = 1 - Math.exp((-2 * Math.PI * fc) / RATE);
  const o = new Float32Array(a.length);
  let y1 = 0, y2 = 0;
  for (let i = 0; i < a.length; i++) { y1 += k * (a[i] - y1); y2 += k * (y1 - y2); o[i] = y2; }
  return o;
}
const gain = (a, dB) => { const k = Math.pow(10, dB / 20); const o = new Float32Array(a.length); for (let i = 0; i < a.length; i++) o[i] = a[i] * k; return o; };
const mix = (...xs) => { const o = new Float32Array(xs[0].length); for (const x of xs) for (let i = 0; i < o.length; i++) o[i] += x[i]; return o; };

const speech = speechTrack();
const SIGNALS = {
  normal: mix(speech, pink(-70)),
  noisy_close: mix(speech, pink(-38)),
  covered_talk: mix(lowpass(gain(speech, -34), 1000), pink(-62)),
  covered_quiet: lowpass(pink(-55), 800),
  across_room: mix(gain(speech, -34), pink(-48)),
  quiet_close: mix(gain(speech, -34), pink(-75)),
  empty_room: pink(-62),
};
function writeWav(name, samples) {
  const pcm = Buffer.alloc(samples.length * 2);
  for (let i = 0; i < samples.length; i++) pcm.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(samples[i] * 32767))), i * 2);
  const head = Buffer.alloc(44);
  head.write("RIFF", 0); head.writeUInt32LE(36 + pcm.length, 4); head.write("WAVEfmt ", 8);
  head.writeUInt32LE(16, 16); head.writeUInt16LE(1, 20); head.writeUInt16LE(1, 22); head.writeUInt32LE(RATE, 24);
  head.writeUInt32LE(RATE * 2, 28); head.writeUInt16LE(2, 32); head.writeUInt16LE(16, 34); head.write("data", 36); head.writeUInt32LE(pcm.length, 40);
  const p = join(dir, `${name}.wav`);
  writeFileSync(p, Buffer.concat([head, pcm]));
  return p;
}

const SETTINGS = {
  // The settings the app opens the microphone with (Sam, 11 Nov 2026: noise suppression and echo cancellation ON at capture).
  "ns+ec+agc": { noiseSuppression: true, echoCancellation: true, autoGainControl: true },
  // The same with the automatic gain off, for comparison: gain is the thing that hid the condition.
  "ns+ec": { noiseSuppression: true, echoCancellation: true, autoGainControl: false },
};
const only = process.env.ONLY ? process.env.ONLY.split(",") : null;
const result = {};
for (const [signal, samples] of Object.entries(SIGNALS)) {
  if (only && !only.includes(signal)) continue;
  const file = writeWav(signal, samples);
  for (const [sname, constraints] of Object.entries(SETTINGS)) {
    let browser;
    try {
      browser = await chromium.launch({ channel: "chrome", args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", `--use-file-for-fake-audio-capture=${file}`] });
    } catch (e) {
      console.error("Could not start Chrome.\n" + String(e instanceof Error ? e.message : e));
      process.exit(2);
    }
    const page = await (await browser.newContext({ permissions: ["microphone"] })).newPage();
    await page.goto(BASE + "/styleguide", { waitUntil: "domcontentloaded", timeout: 30000 });
    const series = await page.evaluate(async ({ constraints, ms }) => {
      const s = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, ...constraints } });
      const applied = s.getAudioTracks()[0].getSettings();
      const ac = new AudioContext();
      const an = ac.createAnalyser();
      an.fftSize = 2048;
      an.smoothingTimeConstant = 0;
      ac.createMediaStreamSource(s).connect(an);
      const t = new Float32Array(an.fftSize);
      const f = new Float32Array(an.frequencyBinCount);
      const hz = ac.sampleRate / an.fftSize;
      const out = { db: [], hf: [], applied: { ns: applied.noiseSuppression, ec: applied.echoCancellation, agc: applied.autoGainControl } };
      await new Promise((resolve) => {
        const t0 = performance.now();
        const id = setInterval(() => {
          an.getFloatTimeDomainData(t);
          let sum = 0;
          for (let i = 0; i < t.length; i++) sum += t[i] * t[i];
          out.db.push(Math.max(-100, 20 * Math.log10(Math.sqrt(sum / t.length) || 1e-6)));
          an.getFloatFrequencyData(f);
          let hi = 0, all = 0;
          for (let i = 1; i < f.length; i++) { const e = Math.pow(10, f[i] / 10); all += e; if (i * hz >= 2000) hi += e; }
          out.hf.push(all > 0 ? hi / all : 0);
          if (performance.now() - t0 >= ms) { clearInterval(id); resolve(); }
        }, 100);
      });
      s.getTracks().forEach((x) => x.stop());
      return out;
    }, { constraints, ms: (SECONDS - 2) * 1000 });
    await browser.close();
    result[`${signal}|${sname}`] = series;
    const db = [...series.db].sort((a, b) => a - b);
    const pct = (p) => db[Math.min(db.length - 1, Math.floor((p / 100) * db.length))];
    console.log(`${signal.padEnd(14)} ${sname.padEnd(10)} applied ${JSON.stringify(series.applied)}  p10 ${pct(10).toFixed(0)}  p50 ${pct(50).toFixed(0)}  p90 ${pct(90).toFixed(0)}  spread ${(pct(90) - pct(10)).toFixed(1)}  peak ${pct(100).toFixed(0)}`);
  }
}
writeFileSync(OUT, JSON.stringify(result));
console.log(`\nseries written to ${OUT}`);
