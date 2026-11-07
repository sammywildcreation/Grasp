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
  TooLongError, UnreadableError,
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
  assert.deepEqual({ ...SQUEEZE }, { sampleRate: 16000, channels: 1, bitrate: 24000, codec: "opus", extension: "ogg", mimeType: "audio/ogg" });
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
  assert.equal(SQUEEZE_COPY.unreadable, "Grasp can't read this file. Try MP3, M4A or WAV.");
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
  assert.deepEqual(workingCopy("uploading", "audio"), { title: "Uploading", line: "Getting your file across. This part is quick." }, "unchanged");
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
  const squeezedUp = s.indexOf("ticket.squeezed.path");
  const originalUp = s.indexOf("void uploadOriginal(");
  const transcribe = s.indexOf("setSourceId(ticket.sourceId)");
  assert.ok(squeeze > 0 && squeeze < ticket && ticket < squeezedUp && squeezedUp < originalUp && originalUp < transcribe, "the order");
  assert.ok(!/await uploadOriginal\(/.test(s), "the original is the background's: the screen never waits for it");
  assert.match(s, /createAudioUpload\(file\.name, file\.size, file\.type, squeezed\.durationMs\)/, "the server is told the length the browser measured");
  assert.match(s, /workingCopy\("squeezing", "audio"\)[\s\S]*value=\{squeezePercent\}/, "a real percentage under the ruled title");
  assert.match(s, /Math\.floor\(f \* 100\)/, "whole percents only");
  assert.ok(!/maxBytesFor\(upload\.kind\)\) \{\s+setError\(upload\.kind === "audio"/.test(s));
  assert.match(s, /upload\.kind === "document" && file\.size > maxBytesFor/, "only a document has a size limit");
  assert.match(s, /squeezeErrorMessage\(e\) \?\? "Grasp can't read this file\. Try MP3, M4A or WAV\."/);
  assert.match(s, /up to two hours/);
});

test("a document's upload is exactly as it was: createUpload, one file, no squeezing", () => {
  const s = read("../components/DocumentUpload.tsx");
  assert.match(s, /await createUpload\(file\.name, file\.size, file\.type\)/);
  assert.match(s, /\.uploadToSignedUrl\(ticket\.path, ticket\.token, file\)/);
  const actions = read("../app/(app)/actions.ts");
  assert.match(actions, /upload\.kind === "audio" \? size > MAX_AUDIO_BYTES : size > maxBytesFor\(upload\.kind\)/);
});

test("the server action takes no size and checks the LENGTH, and signs two objects at the two paths", () => {
  const a = read("../app/(app)/actions.ts");
  assert.match(a, /durationMs > MAX_AUDIO_DURATION_MS\) return \{ ok: false, error: "This audio is longer than two hours\. Try a shorter one\." \}/);
  assert.match(a, /squeezed\.\$\{SQUEEZE\.extension\}/);
  assert.match(a, /original\.\$\{upload\.ext\}/);
  assert.match(a, /original_state: "uploading"/);
  assert.match(a, /storage_path: originalPath, transcribe_path: squeezedPath/);
});

test("deleting a source removes BOTH objects", () => {
  const a = read("../app/(app)/actions.ts");
  assert.match(a, /select\("storage_path, transcribe_path"\)/);
  assert.match(a, /\[source\?\.storage_path, source\?\.transcribe_path\]\.filter/);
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

test("the upload screen sends the SQUEEZED blob, not the file, to the squeezed path; the original goes to its own", () => {
  const s = read("../components/DocumentUpload.tsx");
  assert.match(s, /uploadToSignedUrl\(ticket\.squeezed\.path, ticket\.squeezed\.token, squeezed\.blob, \{ upsert: true \}\)/);
  assert.match(s, /void uploadOriginal\(ticket\.sourceId, file, ticket\.original\)/);
  assert.match(read("./original-upload.ts"), /window\.addEventListener\("beforeunload", warnBeforeLeaving\)/);
});
