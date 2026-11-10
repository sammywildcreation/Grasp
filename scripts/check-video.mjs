/**
 * Does VIDEO work, in a real browser, on real video files?  (video, 10 Nov 2026)
 *
 * The claim to prove is that video is audio with a picture, and that no second path exists: the squeeze that already runs for audio opens
 * mp4, mov and webm as they are and takes the sound out of them. This drives the Chrome already on the machine (playwright-core, no
 * download), BUILDS real video files in it (an H.264/AAC MP4, an H.264/AAC MOV, a VP9/Opus WebM: a coloured picture with a black intro, and
 * real speech from macOS `say` as the sound), and runs the REAL modules over them:
 *
 *   - `squeezeAudio`: each container squeezes to mono 16 kHz Opus in Ogg, the right length, and the output decodes back;
 *   - `makeListeningCopy`: each makes the WebM/Opus copy the player plays;
 *   - `extractThumbnail`: a JPEG, under a hundred kilobytes, 640 wide, NOT the black first frame (a black intro is passed over);
 *   - the local player: Chrome's own <video> plays the file from a blob: URL, reads its length and SEEKS in it, and `readVideoDurationMs` agrees;
 *   - the unhappy files: a video with no sound is a NoSoundError with its own sentence; an audio-only .mp4 has no picture; a long dark
 *     video still gets its brightest frame; random bytes are no thumbnail and no crash; a clip shorter than the sample times is sampled inside itself.
 *
 * NOT IN `npm run verify`: needs Chrome, takes about a minute, like check:squeeze. Exits 2 when Chrome is missing, and skips (says so) a
 * container this Chrome cannot ENCODE to make a fixture (that is a limit of building the test file, not of reading one).
 * WHAT IT CANNOT SEE: other browsers, a phone, HEVC (no encoder to make one), a file larger than memory, and Groq.
 *
 * Usage: npm run check:video
 */
import { chromium } from "playwright-core";
import { createServer } from "node:http";
import { readFileSync, mkdtempSync, writeFileSync } from "node:fs";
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
  "/video-thumbnail.mjs": [transpile("lib/video-thumbnail.ts"), "text/javascript"],
  "/local-media.mjs": [transpile("lib/local-media.ts"), "text/javascript"],
  "/mediabunny.mjs": [readFileSync(join(ROOT, "node_modules/mediabunny/dist/bundles/mediabunny.min.mjs"), "utf8"), "text/javascript"],
  "/": ["<!doctype html><title>video</title>", "text/html"],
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

function realSpeechWav() {
  try {
    const dir = mkdtempSync(join(tmpdir(), "grasp-say-"));
    const text =
      "Measuring social impact starts with a plain question: what changed for the people you serve, and how would you know? " +
      "A funder wants to see evidence that the change is real, not a story about activity. Outputs are what you did, outcomes are " +
      "what changed, and impact is what would not have happened without you.";
    execFileSync("say", ["-o", join(dir, "s.aiff"), text]);
    execFileSync("afconvert", ["-f", "WAVE", "-d", "LEI16@22050", "-c", "1", join(dir, "s.aiff"), join(dir, "s.wav")]);
    const wav = readFileSync(join(dir, "s.wav"));
    // The same speech padded with silence to 20 s, written as AAC in an M4A by the OS: this Chrome cannot ENCODE AAC, so the MP4 and MOV
    // fixtures are given the OS's own AAC packets (copied, never decoded) next to H.264 that Chrome does encode.
    const dataAt = wav.indexOf("data") + 8;
    const pcm = Buffer.alloc(22050 * 2 * 20);
    wav.subarray(dataAt, dataAt + Math.min(pcm.length, wav.length - dataAt)).copy(pcm);
    // The OS's WAV can carry extra chunks before `data`, so a header is written from scratch (22.05 kHz, mono, 16-bit).
    const head = Buffer.alloc(44);
    head.write("RIFF", 0); head.writeUInt32LE(36 + pcm.length, 4); head.write("WAVEfmt ", 8);
    head.writeUInt32LE(16, 16); head.writeUInt16LE(1, 20); head.writeUInt16LE(1, 22); head.writeUInt32LE(22050, 24);
    head.writeUInt32LE(22050 * 2, 28); head.writeUInt16LE(2, 32); head.writeUInt16LE(16, 34); head.write("data", 36); head.writeUInt32LE(pcm.length, 40);
    writeFileSync(join(dir, "p.wav"), Buffer.concat([head, pcm]));
    execFileSync("afconvert", ["-f", "m4af", "-d", "aac", "-c", "1", "-b", "64000", join(dir, "p.wav"), join(dir, "p.m4a")]);
    return { wav: [...wav], m4a: [...readFileSync(join(dir, "p.m4a"))] };
  } catch {
    return null;
  }
}
const speechBoth = realSpeechWav();
const speech = speechBoth?.wav ?? null;
const aacBytes = speechBoth?.m4a ?? null;
if (!speech) console.log("(no macOS `say`: the sound in the fixtures is a synthetic tone)");

const R = await page.evaluate(async ([speechBytes, aacBytes]) => {
  const sq = await import("/squeeze.mjs");
  const th = await import("/video-thumbnail.mjs");
  const lm = await import("/local-media.mjs");
  const mb = await import("/mediabunny.mjs");
  const out = { fixtures: {}, cases: {} };

  const rate = 22050;
  async function soundBuffer(seconds) {
    const ctx = new OfflineAudioContext(1, 1, rate);
    const buf = ctx.createBuffer(1, Math.round(seconds * rate), rate);
    if (speechBytes) {
      const spoken = await ctx.decodeAudioData(new Uint8Array(speechBytes).buffer);
      buf.getChannelData(0).set(spoken.getChannelData(0).subarray(0, buf.length));
    } else {
      const d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = 0.3 * Math.sin((2 * Math.PI * 220 * i) / rate) * (Math.sin(i / 4000) > 0 ? 1 : 0.2);
    }
    return buf;
  }

  /** A real video file: a picture (black until `blackUntil` seconds, then a coloured scene) and, optionally, the sound. */
  async function makeVideo({ format, vcodec, acodec, seconds, blackUntil = 0, sound = true, silentPicture = false }) {
    const W = 640, H = 360, fps = 10;
    const canEnc = vcodec && (await mb.canEncodeVideo(vcodec, { width: W, height: H, bitrate: 800_000 }));
    if (vcodec && !canEnc) return { skipped: `this Chrome cannot encode ${vcodec}` };
    // AAC: this Chrome cannot encode it, so the OS's own AAC packets (made by afconvert, padded to the same 20 s) are copied in.
    const copyAac = sound && acodec === "aac" && !(await mb.canEncodeAudio("aac", { numberOfChannels: 1, sampleRate: rate, bitrate: 64000 }));
    if (copyAac && !aacBytes) return { skipped: "this Chrome cannot encode aac and there is no afconvert to make some" };
    if (sound && !copyAac && !(await mb.canEncodeAudio(acodec, { numberOfChannels: 1, sampleRate: rate, bitrate: 64000 }))) return { skipped: `this Chrome cannot encode ${acodec}` };
    const output = new mb.Output({ format, target: new mb.BufferTarget() });
    let vsrc = null;
    if (vcodec) {
      const canvas = new OffscreenCanvas(W, H);
      const ctx = canvas.getContext("2d");
      vsrc = new mb.CanvasSource(canvas, { codec: vcodec, bitrate: 800_000 });
      output.addVideoTrack(vsrc, { frameRate: fps });
      var draw = (t) => {
        if (silentPicture || t < blackUntil) {
          ctx.fillStyle = "#000"; ctx.fillRect(0, 0, W, H);
        } else {
          const g = ctx.createLinearGradient(0, 0, W, H);
          g.addColorStop(0, "#fa5d19"); g.addColorStop(1, "#2a5bd7");
          ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
          ctx.fillStyle = "#fff"; ctx.font = "48px sans-serif"; ctx.fillText("Grasp " + t.toFixed(1), 40, 190);
        }
      };
    }
    let asrc = null;
    if (copyAac) {
      asrc = new mb.EncodedAudioPacketSource("aac");
      output.addAudioTrack(asrc);
    } else if (sound) {
      asrc = new mb.AudioBufferSource({ codec: acodec, bitrate: 64000 });
      output.addAudioTrack(asrc);
    }
    await output.start();
    if (vsrc) for (let i = 0; i < seconds * fps; i++) { draw(i / fps); await vsrc.add(i / fps, 1 / fps); }
    if (copyAac) {
      const inp = new mb.Input({ source: new mb.BlobSource(new Blob([new Uint8Array(aacBytes)])), formats: mb.ALL_FORMATS });
      const track = await inp.getPrimaryAudioTrack();
      const decoderConfig = await track.getDecoderConfig();
      let first = true;
      for await (const packet of new mb.EncodedPacketSink(track).packets()) {
        await asrc.add(packet, first ? { decoderConfig } : undefined);
        first = false;
      }
    } else if (asrc) await asrc.add(await soundBuffer(seconds));
    await output.finalize();
    return { blob: new Blob([output.target.buffer]), bytes: output.target.buffer.byteLength };
  }

  const ofMime = { mp4: "video/mp4", mov: "video/quicktime", webm: "video/webm", m4v: "video/x-m4v" };
  const formats = {
    mp4: { format: new mb.Mp4OutputFormat(), vcodec: "avc", acodec: "aac" },
    // M4V is the same ISO container under Apple's name; built as its own file so the name and the type are the ones a reader's file has.
    m4v: { format: new mb.Mp4OutputFormat(), vcodec: "avc", acodec: "aac" },
    mov: { format: new mb.MovOutputFormat(), vcodec: "avc", acodec: "aac" },
    webm: { format: new mb.WebMOutputFormat(), vcodec: "vp9", acodec: "opus" },
  };
  for (const [name, f] of Object.entries(formats)) {
    // 20 s with a black intro of 5 s: the sample at 3 s is black, so the thumbnail has to move on.
    const made = await makeVideo({ ...f, seconds: 20, blackUntil: 5 });
    if (made.skipped) { out.fixtures[name] = { skipped: made.skipped }; continue; }
    const file = new File([made.blob], `clip.${name}`, { type: ofMime[name] });
    const c = { fileBytes: file.size };
    {
      const inp = new mb.Input({ source: new mb.BlobSource(file), formats: mb.ALL_FORMATS });
      const tr = await inp.getTracks();
      c.tracks = tr.map((t) => `${t.type}:${t.codec}`);
      inp.dispose();
    }

    // 1. the squeeze, unchanged, on a video container
    try {
      const prog = [];
      const r = await sq.squeezeAudio(file, { engine: "webcodecs", onProgress: (p) => prog.push(p) });
      const head = new Uint8Array(await r.blob.slice(0, 64).arrayBuffer());
      const text = String.fromCharCode(...head);
      const ctx = new AudioContext({ sampleRate: 16000 });
      let dec = null;
      try { const a = await ctx.decodeAudioData(await r.blob.arrayBuffer()); dec = { duration: a.duration, rate: a.sampleRate, channels: a.numberOfChannels }; } catch (e) { dec = { error: String(e) }; }
      const made = new mb.Input({ source: new mb.BlobSource(r.blob), formats: mb.ALL_FORMATS });
      const kinds = (await made.getTracks()).map((t) => `${t.type}:${t.codec}`);
      made.dispose();
      c.squeeze = { tracks: kinds, ok: true, bytes: r.blob.size, durationMs: r.durationMs, engine: r.engine, ogg: text.startsWith("OggS"), opus: text.includes("OpusHead"), dec, progressEnds: prog.at(-1) };
    } catch (e) { c.squeeze = { ok: false, error: e?.name, message: e?.message }; }

    // 2. the listening copy, from the same file
    try {
      const r = await sq.makeListeningCopy(file, { engine: "webcodecs" });
      const head = new Uint8Array(await r.blob.slice(0, 4).arrayBuffer());
      const made = new mb.Input({ source: new mb.BlobSource(r.blob), formats: mb.ALL_FORMATS });
      const kinds = (await made.getTracks()).map((t) => `${t.type}:${t.codec}`);
      made.dispose();
      c.listen = { ok: true, bytes: r.blob.size, durationMs: r.durationMs, ebml: head[0] === 0x1a && head[1] === 0x45, tracks: kinds };
    } catch (e) { c.listen = { ok: false, error: e?.name, message: e?.message }; }

    // 3. the thumbnail
    const t0 = performance.now();
    const thumb = await th.extractThumbnail(file);
    c.thumb = { hasPicture: thumb.hasPicture, ms: performance.now() - t0 };
    if (thumb.blob) {
      const bmp = await createImageBitmap(thumb.blob);
      const probe = new OffscreenCanvas(32, 18);
      const px = probe.getContext("2d");
      px.drawImage(bmp, 0, 0, 32, 18);
      c.thumb = { ...c.thumb, type: thumb.blob.type, bytes: thumb.blob.size, width: bmp.width, height: bmp.height, mean: th.meanBrightness(px.getImageData(0, 0, 32, 18).data) };
    }

    // 4. Chrome's own player, from the file on disk: a blob: URL, the length, a seek
    c.play = await new Promise((resolve) => {
      const el = document.createElement("video");
      const url = URL.createObjectURL(file);
      el.preload = "metadata";
      el.muted = true;
      const timer = setTimeout(() => resolve({ error: "timeout" }), 15000);
      el.onerror = () => { clearTimeout(timer); resolve({ error: "player error " + (el.error?.code ?? "") }); };
      el.onloadedmetadata = () => {
        const duration = el.duration;
        el.onseeked = () => { clearTimeout(timer); resolve({ duration, seekedTo: el.currentTime, wanted: 12, w: el.videoWidth, h: el.videoHeight }); URL.revokeObjectURL(url); };
        el.currentTime = 12;
      };
      el.src = url;
    });
    c.readMs = await lm.readVideoDurationMs(file);
    out.cases[name] = c;
  }

  // The unhappy files, on the container that exists everywhere this runs.
  const base = formats.webm;
  const silent = await makeVideo({ ...base, seconds: 6, sound: false });
  if (!silent.skipped) {
    const f = new File([silent.blob], "silent.webm", { type: "video/webm" });
    try { await sq.squeezeAudio(f, { engine: "webcodecs" }); out.silent = { ok: true }; }
    catch (e) { out.silent = { error: e?.name, message: sq.squeezeErrorMessage(e, "video") }; }
    out.silentThumb = (await th.extractThumbnail(f)).hasPicture;
  }
  const soundOnly = await makeVideo({ format: new mb.Mp4OutputFormat(), vcodec: null, acodec: "aac", seconds: 6 });
  if (!soundOnly.skipped) {
    const t = await th.extractThumbnail(new File([soundOnly.blob], "talk.mp4", { type: "video/mp4" }));
    out.audioOnlyMp4 = { hasPicture: t.hasPicture, blob: t.blob };
  }
  const dark = await makeVideo({ ...base, seconds: 20, silentPicture: true });
  if (!dark.skipped) {
    const t = await th.extractThumbnail(new File([dark.blob], "dark.webm", { type: "video/webm" }));
    out.dark = { hasPicture: t.hasPicture, bytes: t.blob?.size ?? null };
  }
  const short = await makeVideo({ ...base, seconds: 2, blackUntil: 0 });
  if (!short.skipped) {
    const t = await th.extractThumbnail(new File([short.blob], "short.webm", { type: "video/webm" }));
    out.short = { hasPicture: t.hasPicture, bytes: t.blob?.size ?? null };
  }
  const junk = await th.extractThumbnail(new Blob([crypto.getRandomValues(new Uint8Array(50000))], { type: "video/mp4" }));
  out.junk = { hasPicture: junk.hasPicture, blob: junk.blob };
  return out;
}, [speech, aacBytes]);

console.log("\nvideo containers, each built here and read by the real modules:");
for (const name of ["mp4", "m4v", "mov", "webm"]) {
  if (R.fixtures[name]?.skipped) { console.log(`  · ${name}: skipped, ${R.fixtures[name].skipped} (a limit of making the test file)`); continue; }
  const c = R.cases[name];
  if (!c) continue;
  console.log(`  · ${name}: file ${(c.fileBytes / 1024).toFixed(0)} KB, tracks ${c.tracks.join(", ")}`);
  check(c.squeeze.ok, `${name}: the squeeze takes the sound out of a video container as it is${c.squeeze.ok ? "" : ` (${c.squeeze.error}: ${c.squeeze.message})`}`);
  if (c.squeeze.ok) {
    check(Math.abs(c.squeeze.durationMs - 20000) < 800, `${name}: ${c.squeeze.durationMs} ms long (the video is 20 s)`);
    check(c.squeeze.ogg && c.squeeze.opus, `${name}: Opus in Ogg, the same file audio makes`);
    check(c.squeeze.dec && !c.squeeze.dec.error && Math.abs(c.squeeze.dec.duration - 20) < 1 && c.squeeze.dec.channels === 1, `${name}: decodes back (${JSON.stringify(c.squeeze.dec)})`);
    check(c.squeeze.progressEnds === 1, `${name}: progress ends at 1`);
    check(c.squeeze.engine === "webcodecs", `${name}: on the light path, no ffmpeg`);
  }
  // WHAT WE SENT, not only what we did not send (10 Nov 2026): the first version of this check proved the length and the container of the listening copy
  // and never looked INSIDE it, and the copy held the whole video re-encoded. Both uploaded copies are opened here and must hold sound and only sound.
  check(c.squeeze.ok && c.squeeze.tracks.length > 0 && c.squeeze.tracks.every((t) => t.startsWith("audio:")), `${name}: the TRANSCRIPTION copy holds no video track (${c.squeeze.tracks?.join(",")})`);
  check(c.listen.ok && c.listen.tracks.length === 1 && c.listen.tracks[0] === "audio:opus", `${name}: the LISTENING copy holds ONE audio:opus track and no video (${c.listen.tracks?.join(",")})`);
  check(c.listen.bytes < 120 * 1024, `${name}: and is only sound's size, ${(c.listen.bytes / 1024).toFixed(0)} KB for 20 s (the copy that held the picture was ${name === "webm" ? "519" : "143"} KB)`);
  check(c.listen.ok && c.listen.ebml && Math.abs(c.listen.durationMs - 20000) < 800, `${name}: the listening copy is a WebM of the whole length (${(c.listen.bytes / 1024).toFixed(0)} KB)`);
  check(c.thumb.hasPicture && c.thumb.type === "image/jpeg", `${name}: a JPEG thumbnail`);
  check(c.thumb.bytes > 0 && c.thumb.bytes < 100 * 1024, `${name}: the thumbnail is ${((c.thumb.bytes ?? 0) / 1024).toFixed(1)} KB (a few tens of kilobytes, not megabytes)`);
  check(c.thumb.width === 640, `${name}: 640 wide (${c.thumb.width}x${c.thumb.height})`);
  check(c.thumb.mean > 14, `${name}: NOT the black intro: mean brightness ${c.thumb.mean?.toFixed(0)} (the 3 s sample is black, so a later frame was taken)`);
  check(c.thumb.ms < 4000, `${name}: the thumbnail took ${c.thumb.ms.toFixed(0)} ms`);
  check(!c.play.error && Math.abs(c.play.duration - 20) < 1, `${name}: Chrome's own <video> plays the file from a blob: URL, ${c.play.duration?.toFixed?.(1)} s${c.play.error ? " " + c.play.error : ""}`);
  check(!c.play.error && Math.abs(c.play.seekedTo - c.play.wanted) < 1.5, `${name}: and SEEKS in it (asked for 12 s, landed at ${c.play.seekedTo?.toFixed?.(1)} s; picture ${c.play.w}x${c.play.h})`);
  check(Math.abs(c.readMs - 20000) < 800, `${name}: readVideoDurationMs agrees: ${c.readMs} ms`);
}
console.log("\nthe unhappy files:");
if (R.silent) {
  check(R.silent.error === "NoSoundError", `a video with no audio track is a NoSoundError, not "can't read this file" (${R.silent.error})`);
  check(R.silent.message === "This file has no sound for Grasp to listen to.", "and it has its own sentence");
  check(R.silentThumb === true, "and it still HAS a picture (it is a video, only a silent one)");
}
if (R.audioOnlyMp4) check(R.audioOnlyMp4.hasPicture === false && R.audioOnlyMp4.blob === null, "an audio-only .mp4 has no picture, so it is stored as audio");
if (R.dark) check(R.dark.hasPicture && R.dark.bytes > 0, `a long all-dark video still gets its brightest frame (${R.dark.bytes} bytes), and nothing throws`);
if (R.short) check(R.short.hasPicture && R.short.bytes > 0, "a 2 s clip is sampled inside itself, never past its end");
check(R.junk.blob === null, "random bytes are no thumbnail and no crash");

await browser.close();
server.close();
if (failures.length) {
  console.error(`\n${failures.length} check(s) failed:\n  - ${failures.join("\n  - ")}`);
  process.exit(1);
}
console.log("\nvideo: all checks passed");
