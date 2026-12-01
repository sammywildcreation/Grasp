/**
 * Squeezing audio in the browser (audio slice two). `squeezeAudio` itself runs on the browser's audio decoders and encoder and is
 * proved in a real Chrome by `npm run check:squeeze` (a two-hour input, memory, progress, the heavy path). What can be proved here
 * is everything around it: the budget that has to hold at two hours, the words, the errors, the heavy path's parsing and its pinned
 * files, and the wiring of the upload screen.
 */
import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  estimateSqueezedBytes, fitsGroq, GROQ_MAX_BYTES, MAX_AUDIO_DURATION_MS, SQUEEZE, SQUEEZE_COPY, squeezeErrorMessage,
  TooLongError, UnreadableError, UnsupportedBrowserError, FFMPEG_FALLBACK_ENABLED, LISTEN, STORAGE_FILE_LIMIT_BYTES, LISTEN_BUDGET_SHARE,
  estimateListeningBytes, estimateBytes, maxBitrateUnderGroq, canOpenAudioHere, squeezeAudio,
} from "./squeeze.ts";
import { MAX_AUDIO_BYTES } from "./upload.ts";
import { MAX_AUDIO_BYTES as FUNCTION_MAX } from "../supabase/functions/_shared/transcription.ts";
import { FFMPEG_CORE, ffmpegArgs, parseClock, readLogLine } from "./squeeze-ffmpeg.ts";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const HOUR = 3600_000;

test("the squeezed output of a TWO-HOUR input is under Groq's cap, by the budget and with room to spare", () => {
  const bytes = estimateSqueezedBytes(2 * HOUR);
  assert.ok(fitsGroq(bytes), `${(bytes / 1048576).toFixed(1)} MB`);
  assert.ok(bytes < GROQ_MAX_BYTES * 0.9, "at least ten percent of margin: the estimate is the bitrate, and the encoder varies around it");
  assert.equal(MAX_AUDIO_DURATION_MS, 2 * HOUR);
  // The real encode measured 20.4 MB for two hours (npm run check:squeeze); the estimate must not be below what was measured.
  assert.ok(bytes >= 20.4 * 1024 * 1024 * 0.98);
  assert.ok(!fitsGroq(estimateSqueezedBytes(3 * HOUR)), "and three hours would not fit: the limit is length, and it is the right one");
});

test("the budget is monotonic and zero for nothing", () => {
  assert.equal(estimateSqueezedBytes(0), 0);
  assert.equal(estimateSqueezedBytes(-5), 0);
  let last = 0;
  for (let m = 1; m <= 200; m += 7) { const b = estimateSqueezedBytes(m * 60_000); assert.ok(b > last); last = b; }
});

test("what is produced is what Groq reads: mono, 16 kHz, Opus at a speech bitrate, in Ogg (Groq lists ogg and webm, not bare Opus)", () => {
  // CHANGED ON PURPOSE (9 Nov 2026): the profile gained `container`, because the listening copy is the same shape in another wrapper.
  // Every value Groq reads is the one it was.
  assert.deepEqual({ ...SQUEEZE }, { sampleRate: 16000, channels: 1, bitrate: 24000, codec: "opus", extension: "ogg", mimeType: "audio/ogg", container: "ogg", overhead: 1.03 });
  const functions = read("../supabase/functions/_shared/transcription.ts");
  assert.match(functions, /AUDIO_EXTENSIONS = \["mp3", "m4a", "wav", "flac", "ogg", "mpga"\]/, "the function accepts the extension the squeezed file has");
});

test("the 25 MB cap is written the same in the browser and in the function, and means the SQUEEZED file", () => {
  assert.equal(GROQ_MAX_BYTES, 25 * 1024 * 1024);
  assert.equal(MAX_AUDIO_BYTES, GROQ_MAX_BYTES);
  assert.equal(FUNCTION_MAX, GROQ_MAX_BYTES);
});

test("the words are the ruled ones, and nothing says megabytes any more", () => {
  assert.equal(SQUEEZE_COPY.tooLong, "This audio is longer than two hours. Try a shorter one.");
  // CHANGED ON PURPOSE (10 Nov 2026, video): ruling 9 of the audio and video plan, now that video is taken: it names the video formats.
  assert.equal(SQUEEZE_COPY.unreadable, "Grasp can't read this file. Try MP4, MOV, M4A, MP3 or WAV.");
  assert.equal(SQUEEZE_COPY.tooLongVideo, "This video is longer than two hours. Try a shorter one.");
  assert.equal(SQUEEZE_COPY.progressTitle, "Getting your file ready");
  assert.equal(SQUEEZE_COPY.progressLine, "Squeezing it down so it uploads quickly.");
  assert.ok(!Object.values(SQUEEZE_COPY).some((s) => /\bMB\b|megabyte|too big/i.test(s)));
});

test("an error from the squeezer becomes the right sentence, and a foreign error becomes none (the caller says what it knows)", () => {
  assert.equal(squeezeErrorMessage(new TooLongError(3 * HOUR)), SQUEEZE_COPY.tooLong);
  assert.equal(squeezeErrorMessage(new UnreadableError()), SQUEEZE_COPY.unreadable);
  assert.equal(squeezeErrorMessage(new Error("boom")), null);
  assert.equal(squeezeErrorMessage("nope"), null);
  assert.equal(new TooLongError(1).durationMs, 1);
});

test("the working line is the ruled pair, through the one place the upload screen's words come from", async () => {
  const { workingCopy } = await import("./upload-status.ts");
  assert.deepEqual(workingCopy("squeezing", "audio"), { title: "Getting your file ready", line: "Squeezing it down so it uploads quickly." });
  assert.deepEqual(workingCopy("uploading", "audio"), { title: "Uploading", line: "" }, "CHANGED ON PURPOSE (1 Dec 2026): no supporting line; the percentage under the title says it");
});

/* ---------------------------------------------------------------------------------- the heavy path */

test("ffmpeg is asked for exactly the light path's output: mono, 16 kHz, Opus, 24 kbps, Ogg", () => {
  const a = ffmpegArgs("/in/input", "/out.ogg");
  const at = (flag) => a[a.indexOf(flag) + 1];
  assert.equal(at("-i"), "/in/input");
  assert.equal(at("-ac"), "1");
  assert.equal(at("-ar"), "16000");
  assert.equal(at("-c:a"), "libopus");
  assert.equal(at("-b:a"), "24000");
  assert.equal(at("-f"), "ogg");
  assert.ok(a.includes("-vn"), "no video stream is carried");
  assert.equal(a[a.length - 1], "/out.ogg");
});

test("ffmpeg's log is read for the length of the input and how far along it is, and nothing else", () => {
  assert.equal(parseClock("00:37:12.34"), 2_232_340);
  assert.equal(parseClock("01:00:00.00"), 3_600_000);
  assert.equal(parseClock("nonsense"), null);
  assert.deepEqual(readLogLine("  Duration: 00:37:12.34, start: 0.000000, bitrate: 128 kb/s"), { duration: 2_232_340 });
  assert.deepEqual(readLogLine("size=     256kB time=00:01:30.50 bitrate=  23.2kbits/s speed=85x"), { time: 90_500 });
  assert.deepEqual(readLogLine("size=N/A time=00:00:05.00 bitrate=N/A speed=12x"), { time: 5_000 });
  assert.equal(readLogLine("Stream #0:0: Audio: mp3, 44100 Hz, stereo"), null);
  assert.equal(readLogLine("Duration: N/A, bitrate: N/A"), null);
});

test("the heavy path's files are PINNED to a version and a digest, so a CDN cannot change what runs", () => {
  assert.equal(FFMPEG_CORE.version, "0.12.10");
  for (const a of [FFMPEG_CORE.js, FFMPEG_CORE.wasm]) {
    assert.match(a.url, /@ffmpeg\/core@0\.12\.10\//, "an exact version, never a range or latest");
    assert.match(a.sha256, /^[0-9a-f]{64}$/);
  }
  const src = read("./squeeze-ffmpeg.ts");
  assert.match(src, /sha256Hex\(whole\.buffer\)\) !== asset\.sha256\) throw/, "a file that does not match its digest is refused");
  assert.match(src, /WORKERFS/, "the input is mounted, not copied into wasm memory");
  assert.ok(!/new Worker\(new URL/.test(src), "an inline worker: nothing depends on the bundler");
});

/* ---------------------------------------------------------------------------- the upload screen */

test("the upload screen squeezes BEFORE it uploads, uploads the squeezed copy FIRST, and does not wait for the original", () => {
  const s = read("../components/DocumentUpload.tsx");
  const squeeze = s.indexOf("await squeezeAudio(");
  const ticket = s.indexOf("await createAudioUpload(");
  // CHANGED ON PURPOSE (22 Nov 2026): the ticket and the send go through `transfer` (lib/upload-transfer.ts), so the send names the ticket `t`.
  const squeezedUp = s.indexOf("t.squeezed.path");
  const originalUp = s.indexOf("void prepareListeningCopy(");
  const transcribe = s.indexOf("setSourceId(ticket.sourceId)");
  assert.ok(squeeze > 0 && squeeze < ticket && ticket < squeezedUp && squeezedUp < originalUp && originalUp < transcribe, "the order");
  assert.ok(!/await prepareListeningCopy\(/.test(s), "the listening copy is the background's: the screen never waits for it");
  // CHANGED ON PURPOSE (10 Nov 2026, video): a video also tells the server what the browser found (a picture, a thumbnail); audio passes nothing more.
  assert.match(s, /createAudioUpload\(\s+file\.name,\s+file\.size,\s+file\.type,\s+squeezed\.durationMs,/, "the server is told the length the browser measured");
  // CHANGED ON PURPOSE (10 Nov 2026, video): the working copy takes the file's own kind (audio or video); the squeezing words are the same for both.
  assert.match(s, /workingCopy\("squeezing", kind === "video" \? "video" : "audio"\)[\s\S]*value=\{squeezePercent\}/, "a real percentage under the ruled title");
  assert.match(s, /Math\.floor\(f \* 100\)/, "whole percents only");
  assert.ok(!/maxBytesFor\(upload\.kind\)\) \{\s+setError\(upload\.kind === "audio"/.test(s));
  // CHANGED ON PURPOSE (13 Nov 2026, DOCX and TXT): the limit is by the document's own kind (PDF 50MB, Word 20MB, text 1MB), still only a document's.
  assert.match(s, /upload\.kind === "document" && file\.size > maxBytesForUpload\(upload\)/, "only a document has a size limit");
  assert.match(s, /squeezeErrorMessage\(e, classified\) \?\? SQUEEZE_COPY\.unreadable/);
  // CHANGED ON PURPOSE (10 Nov 2026, the two pills): the format line is per pill and lives in `PILL_COPY` (lib/upload.ts), which the screen reads; both lines still say the limit is length.
  assert.match(s, /PILL_COPY\[pill\]\.formats/);
  assert.match(read("../lib/upload.ts"), /MP4, MOV or WEBM, up to two hours\./);
  assert.match(read("../lib/upload.ts"), /MP3, M4A, WAV, FLAC or OGG, up to two hours\./);
});

test("a document's upload is exactly as it was: createUpload, one file, no squeezing", () => {
  const s = read("../components/DocumentUpload.tsx");
  // CHANGED ON PURPOSE (22 Nov 2026): held so Try again retries the upload itself; the same call, the same file, no squeezing on this path.
  assert.match(s, /makeTicket: \(\) => createUpload\(file\.name, file\.size, file\.type\)/);
  assert.match(s, /uploadWithProgress\(t\.path, t\.token, h\.blob, \{ \.\.\.h\.options/);
  const actions = read("../app/(app)/actions.ts");
  // CHANGED ON PURPOSE (13 Nov 2026, DOCX and TXT): the ceiling is the document's own, by kind. A PDF's is still 50MB and its call is the same.
  assert.match(actions, /upload\.kind === "audio" \? size > MAX_AUDIO_BYTES : size > maxBytesForUpload\(upload\)/);
});

test("the server action takes no size and checks the LENGTH, and signs two objects at the two paths", () => {
  const a = read("../app/(app)/actions.ts");
  // CHANGED ON PURPOSE (10 Nov 2026, video): the sentence names the source's own noun (audio or video), from the one place the words live.
  assert.match(a, /durationMs > MAX_AUDIO_DURATION_MS\) return \{ ok: false, error: kind === "video" \? SQUEEZE_COPY\.tooLongVideo : SQUEEZE_COPY\.tooLong \}/);
  assert.match(a, /squeezed\.\$\{SQUEEZE\.extension\}/);
  assert.match(a, /listen\.\$\{LISTEN\.extension\}/, "the second object is the LISTENING copy, not the reader's original");
  const audioFn = a.slice(a.indexOf("export async function createAudioUpload"), a.indexOf("export async function finishOriginalUpload"));
  assert.ok(!/original\.\$\{upload\.ext\}/.test(audioFn), "the reader's original is no longer uploaded");
  assert.match(a, /\/original\.\$\{upload\.ext\}`;/, "a DOCUMENT's upload is exactly as it was");
  assert.match(a, /original_state: "uploading"/);
  assert.match(a, /storage_path: originalPath, transcribe_path: squeezedPath/);
});

test("deleting a source removes every object it has", () => {
  const a = read("../app/(app)/actions.ts");
  // CHANGED ON PURPOSE (10 Nov 2026, video): a video adds a third object, its thumbnail (the video itself is never stored), removed with the others.
  // CHANGED ON PURPOSE (11 Nov 2026, Record): a recording adds a fourth, the recording exactly as it was made (`raw_path`), removed with the others.
  assert.match(a, /select\("storage_path, transcribe_path, thumbnail_path, raw_path"\)/);
  assert.match(a, /\[source\?\.storage_path, source\?\.transcribe_path, source\?\.thumbnail_path, source\?\.raw_path\]\.filter/);
  assert.match(a, /supabase\.storage\.from\("sources"\)\.remove\(paths\)/);
});

test("what a browser cannot run here is still pinned by its source: the length is checked BEFORE any conversion, and the heavy path stops a too-long file at once", () => {
  const sq = read("./squeeze.ts");
  const tooLong = sq.indexOf("throw new TooLongError(durationMs)");
  assert.ok(tooLong > 0 && tooLong < sq.indexOf("Conversion.init("), "before the conversion is even set up");
  assert.ok(sq.indexOf("Conversion.init(") < sq.indexOf("conversion.execute()"));
  assert.match(sq, /getDurationFromMetadata\(\[track\]\)/, "the cheap read first");
  assert.ok(estimateSqueezedBytes(2 * HOUR) > (SQUEEZE.bitrate / 8) * 7200, "the budget carries the container's framing on top of the bitrate");
  const ff = read("./squeeze-ffmpeg.ts");
  assert.match(ff, /if \(durationMs > MAX_AUDIO_DURATION_MS\) \{\s+worker\.terminate\(\);\s+reject\(new TooLongError\(durationMs\)\);/);
  assert.match(ff, /core\.FS\.mount\(core\.FS\.filesystems\.WORKERFS, \{ blobs: \[\{ name: 'input', data: m\.file \}\] \}, '\/in'\)/);
});

test("the upload screen sends the SQUEEZED blob to the squeezed path; the listening copy is made in the background and goes to its own", () => {
  const s = read("../components/DocumentUpload.tsx");
  assert.match(s, /uploadWithProgress\(t\.squeezed\.path, t\.squeezed\.token, squeezed\.blob, \{ upsert: true, contentType: SQUEEZE\.mimeType/);
  assert.match(s, /void prepareListeningCopy\(ticket\.sourceId, file, ticket\.original\)/, "from the reader's file, not from the squeezed one: it is a different, better copy");
  const bg = read("./listening-copy.ts");
  assert.match(bg, /window\.addEventListener\("beforeunload", warnBeforeLeaving\)/);
  assert.match(bg, /makeListeningCopy\(file\)/);
  assert.match(bg, /uploadWithProgress\(ticket\.path, ticket\.token, copy\.blob, \{ upsert: true, contentType: LISTEN\.mimeType \}\)/);
  assert.ok(!/ffmpeg/i.test(s) && !/ffmpeg/i.test(bg), "the screens know nothing of the heavy path");
});

/* ------------------------------------------------------------------ the heavy path is OFF (9 Nov 2026) */

test("the ffmpeg fallback is off, by one constant, and the code behind it is still there", () => {
  assert.equal(FFMPEG_FALLBACK_ENABLED, false);
  const sq = read("./squeeze.ts");
  assert.match(sq, /export const FFMPEG_FALLBACK_ENABLED = false;/);
  assert.match(sq, /await import\("\.\/squeeze-ffmpeg"\)/, "still reachable: shipping it is one constant");
  assert.ok(read("./squeeze-ffmpeg.ts").includes("export async function squeezeWithFfmpeg"), "not deleted");
  assert.ok(!/FFMPEG_FALLBACK_ENABLED/.test(read("./squeeze-ffmpeg.ts").replace(/\/\*[\s\S]*?\*\//g, "")), "nothing in the heavy path reads the flag: the gate is in squeezeAudio, so a test can still force the path");
});

test("a browser without WebCodecs is told so, BLAMING THE BROWSER, before any file is chosen and again at the point of use", async () => {
  assert.equal(SQUEEZE_COPY.unsupportedBrowser, "Grasp can't open audio in this browser. Try Chrome, Edge or Safari.");
  assert.ok(!/file/i.test(SQUEEZE_COPY.unsupportedBrowser), "the file is fine; the sentence does not say it is not");
  assert.equal(squeezeErrorMessage(new UnsupportedBrowserError()), SQUEEZE_COPY.unsupportedBrowser);
  // Node has no AudioEncoder: it is such a browser.
  assert.equal(await canOpenAudioHere(), false, "the early question answers no");
  await assert.rejects(squeezeAudio(new Blob([new Uint8Array(100)])), UnsupportedBrowserError, "and so does the squeezer, with nothing done to the file");
  await assert.rejects(squeezeAudio(new Blob([new Uint8Array(100)]), { profile: LISTEN }), UnsupportedBrowserError, "the listening copy too");
  const s = read("../components/DocumentUpload.tsx");
  // CHANGED ON PURPOSE (11 Nov 2026, Record): the Record tab needs the same capability (the listening copy is made by the same code), so it asks too; a document still never does.
  assert.match(s, /if \(tab === "document"\) return;[\s\S]*canOpenAudioHere\(\)/, "asked when the audio or record tab is chosen, not when a file is");
  assert.match(s, /const browserCannotOpenAudio = tab === "audio" && audioHere === "no";/);
  assert.match(s, /disabled=\{browserCannotOpenAudio\}/, "the picker is off");
  assert.match(s, /\{browserCannotOpenAudio \? \([\s\S]*SQUEEZE_COPY\.unsupportedBrowser/);
  // A document never asks: the question is only asked for the audio tab.
  assert.ok(s.indexOf("canOpenAudioHere()") > s.indexOf('if (tab === "document") return;'));
});

test("when the BROWSER can do the work but cannot read THIS file, it is the file that is called unreadable", () => {
  const sq = read("./squeeze.ts");
  assert.match(sq, /if \(opts\.engine === "webcodecs" \|\| !FFMPEG_FALLBACK_ENABLED\) throw e instanceof UnreadableError \? e : new UnreadableError\(String\(e\)\);/);
  assert.match(sq, /else if \(!wantFfmpeg && !FFMPEG_FALLBACK_ENABLED\) \{[\s\S]*throw new UnsupportedBrowserError\(\);/);
});

/* ------------------------------------------------------------------ the listening copy (9 Nov 2026) */

test("the listening copy is mono 48 kHz Opus at 28 kbps in WebM, and the transcription copy is untouched", () => {
  assert.deepEqual({ ...LISTEN }, { sampleRate: 48000, channels: 1, bitrate: 28000, codec: "opus", extension: "webm", mimeType: "audio/webm", container: "webm", overhead: 1.10 });
  assert.deepEqual({ ...SQUEEZE }, { sampleRate: 16000, channels: 1, bitrate: 24000, codec: "opus", extension: "ogg", mimeType: "audio/ogg", container: "ogg", overhead: 1.03 });
  assert.ok(LISTEN.bitrate > SQUEEZE.bitrate, "a better copy than the machine's");
});

test("the estimate is never below what a REAL Chrome encode weighed (npm run check:squeeze): WebM carries more framing than Ogg", () => {
  // Measured, two real hours: Ogg at 24 kbps 20.31 MiB; WebM at 24 kbps 22.48 MiB, at 28 kbps 25.84 MiB, at 32 kbps 29.57 MiB.
  const MiB = 1024 * 1024;
  assert.ok(estimateSqueezedBytes(2 * HOUR) >= 20.31 * MiB);
  for (const [kbps, measured] of [[24, 22.48], [28, 25.84], [32, 29.57]]) {
    assert.ok(estimateBytes({ bitrate: kbps * 1000, overhead: LISTEN.overhead }, 2 * HOUR) >= measured * MiB, `${kbps} kbps`);
  }
  assert.ok(LISTEN.overhead > SQUEEZE.overhead, "and the lighter Ogg figure is not borrowed for WebM: that is how the first estimate came out 4% under");
});

test("a TWO-HOUR listening copy fits WELL under the storage limit: under 60% of it, not merely under it", () => {
  assert.equal(STORAGE_FILE_LIMIT_BYTES, 50 * 1024 * 1024);
  const bytes = estimateListeningBytes(2 * HOUR);
  assert.ok(bytes < STORAGE_FILE_LIMIT_BYTES * LISTEN_BUDGET_SHARE, `${(bytes / 1048576).toFixed(1)} MB against ${(STORAGE_FILE_LIMIT_BYTES * LISTEN_BUDGET_SHARE / 1048576).toFixed(1)} MB`);
  assert.ok(bytes > (LISTEN.bitrate / 8) * 7200, "the budget carries the container's framing");
  assert.equal(LISTEN_BUDGET_SHARE, 0.6);
  assert.equal(estimateBytes(LISTEN, 2 * HOUR), bytes);
  assert.ok(estimateListeningBytes(HOUR) < estimateListeningBytes(2 * HOUR), "and shorter is smaller");
  // 32 kbps was the first choice and was refused on this very bar once the real overhead was measured.
  assert.ok(estimateBytes({ bitrate: 32000, overhead: LISTEN.overhead }, 2 * HOUR) >= STORAGE_FILE_LIMIT_BYTES * 0.57, "32 kbps would have sat near 60%");
});

test("ONE FILE: at the listening rate it could NOT serve both (over Groq's cap at two hours); the highest WebM rate that does is about 26 kbps, and 24 kbps does", () => {
  assert.ok(!fitsGroq(estimateListeningBytes(2 * HOUR)), "the listening copy is over Groq's 25 MiB at two hours");
  const ceiling = maxBitrateUnderGroq(2 * HOUR);
  assert.ok(ceiling >= 26_000 && ceiling < 27_000, `${ceiling}`);
  assert.ok(fitsGroq(estimateBytes({ bitrate: ceiling, overhead: LISTEN.overhead }, 2 * HOUR)));
  assert.ok(!fitsGroq(estimateBytes({ bitrate: ceiling + 200, overhead: LISTEN.overhead }, 2 * HOUR)), "and a little more would not");
  assert.ok(fitsGroq(estimateBytes({ bitrate: 24_000, overhead: LISTEN.overhead }, 2 * HOUR)), "24 kbps in WebM fits");
  assert.ok(maxBitrateUnderGroq(HOUR) > 2 * ceiling * 0.99, "an hour has twice the room");
  assert.ok(maxBitrateUnderGroq(2 * HOUR, SQUEEZE.overhead) > ceiling, "Ogg's lighter framing leaves more room than WebM's");
});

test("the listening copy is the same pipeline with another profile, and ffmpeg (if ever on) would make the same thing", () => {
  const sq = read("./squeeze.ts");
  assert.match(sq, /export const makeListeningCopy[\s\S]*profile: LISTEN/);
  assert.match(sq, /profile\.container === "webm" \? new WebMOutputFormat\(\) : new OggOutputFormat\(\)/);
  const a = ffmpegArgs("/in/input", "/out.webm", LISTEN);
  const at = (flag) => a[a.indexOf(flag) + 1];
  assert.equal(at("-ar"), "48000");
  assert.equal(at("-b:a"), "28000");
  assert.equal(at("-f"), "webm");
  assert.equal(a[a.length - 1], "/out.webm");
});

test("the server action names the second file for what it is, and an older source's re-add is pointed at a path of the right format", () => {
  const a = read("../app/(app)/actions.ts");
  assert.match(a, /const path = `\$\{folder\}\/listen\.\$\{LISTEN\.extension\}`;/);
  assert.match(a, /\.update\(\{ storage_path: path, original_state: "uploading"/, "the source now points at the file it will play");
  assert.match(a, /size_bytes: originalBytes,/, "size_bytes is still the reader's own file: it is how choosing the file again is recognised");
});
