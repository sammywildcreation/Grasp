/**
 * Video (10 Nov 2026): the pure rules. The browser half (a real MP4, MOV and WebM squeezed, thumbnailed and played) is `npm run check:video`.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { candidateTimes, DARK_MEAN, isDark, meanBrightness, pickFrame, THUMBNAIL_AT_SECONDS } from "./video-thumbnail.ts";
import { sameVideo, SAME_VIDEO_DURATION_TOLERANCE_MS } from "./local-media.ts";
import { VIDEO_COPY } from "./video-copy.ts";
import { ORIGINAL_COPY } from "./original-state.ts";
import { squeezeErrorMessage, NoSoundError, UnreadableError, TooLongError, SQUEEZE_COPY } from "./squeeze.ts";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");

/* ------------------------------------------------------------------------------------------ the thumbnail */

test("the first moment tried is a few seconds in, never 0:00", () => {
  assert.equal(THUMBNAIL_AT_SECONDS, 3);
  const t = candidateTimes(600);
  assert.equal(t[0], 3);
  assert.ok(t.every((x) => x > 0), "no candidate is the first frame of a long video");
});

test("a short clip is sampled inside itself: a tenth of the way in at most, never past its end", () => {
  for (const d of [1, 2, 5, 9]) {
    const t = candidateTimes(d);
    assert.ok(t[0] <= d * 0.1 + 1e-9, `${d}: ${t}`);
    assert.ok(t.every((x) => x <= d * 0.9 + 1e-9), `${d}: ${t} stays inside`);
  }
});

test("candidates are in order, de-duplicated, and unknown or zero length gives the first frame rather than nothing", () => {
  const t = candidateTimes(120);
  assert.deepEqual(t, [...new Set(t)]);
  assert.deepEqual(t, [...t].sort((a, b) => a - b));
  for (const bad of [0, -5, NaN, Infinity]) assert.deepEqual(candidateTimes(bad), [0], String(bad));
});

test("brightness is Rec. 601 luma over RGBA, and black is dark while a coloured scene is not", () => {
  assert.equal(meanBrightness([0, 0, 0, 255, 0, 0, 0, 255]), 0);
  assert.equal(meanBrightness([255, 255, 255, 255]), 255);
  assert.ok(Math.abs(meanBrightness([255, 0, 0, 255]) - 76.245) < 0.01, "red is 0.299 of white");
  assert.equal(meanBrightness([]), 0);
  assert.equal(isDark(0), true);
  assert.equal(isDark(DARK_MEAN - 0.01), true);
  assert.equal(isDark(DARK_MEAN), false, "at the line is not dark");
  assert.equal(isDark(113), false);
});

test("the frame kept is the first that is not dark, else the brightest, else none", () => {
  assert.equal(pickFrame([]), null);
  assert.deepEqual(pickFrame([{ mean: 2, id: "a" }, { mean: 90, id: "b" }, { mean: 200, id: "c" }]), { mean: 90, id: "b" }, "the FIRST bright one, not the brightest");
  assert.deepEqual(pickFrame([{ mean: 2, id: "a" }, { mean: 9, id: "b" }, { mean: 5, id: "c" }]), { mean: 9, id: "b" }, "all dark: the brightest");
});

test("the thumbnail never throws, and only an affirmative 'no video track' turns a video into audio", () => {
  const src = read("./video-thumbnail.ts");
  assert.match(src, /if \(!track\) return \{ hasPicture: false, blob: null \};/);
  assert.match(src, /catch \{[\s\S]*?return \{ hasPicture: true, blob: null \};/, "a failure to look is not evidence there is nothing to see");
  assert.equal([...src.matchAll(/hasPicture: false/g)].length, 2, "false appears once in the code and once in the type: nowhere else");
  assert.match(src, /track\.canDecode\(\)\)\) return \{ hasPicture: true, blob: null \}/, "a picture this browser cannot decode is still a picture");
});

/* ------------------------------------------------------------------------------------------ the same file */

test("choosing the file again: the same size and length is the same video; a different size or length is not", () => {
  const stored = { sizeBytes: 400_000_000, durationMs: 2_220_000 };
  assert.deepEqual(sameVideo({ size: 400_000_000 }, stored, 2_220_400), { ok: true });
  assert.deepEqual(sameVideo({ size: 400_000_001 }, stored, 2_220_000), { ok: false, reason: "different_file" });
  assert.deepEqual(sameVideo({ size: 400_000_000 }, stored, 2_220_000 + SAME_VIDEO_DURATION_TOLERANCE_MS + 1), { ok: false, reason: "different_file" });
  assert.deepEqual(sameVideo({ size: 400_000_000 }, stored, 2_220_000 - SAME_VIDEO_DURATION_TOLERANCE_MS), { ok: true }, "the tolerance is inclusive");
});

test("a video with no audio track is told apart in the squeezer, and only there", () => {
  const src = read("./squeeze.ts");
  assert.match(src, /if \(!track\) throw new NoSoundError\(\);/);
  assert.equal([...src.matchAll(/new NoSoundError\(/g)].length, 1, "one place says there is no sound");
});

test("a file this browser cannot read is its own answer, and the size is checked first", () => {
  const stored = { sizeBytes: 100, durationMs: 5000 };
  assert.deepEqual(sameVideo({ size: 100 }, stored, null), { ok: false, reason: "cannot_play" });
  assert.deepEqual(sameVideo({ size: 99 }, stored, null), { ok: false, reason: "different_file" }, "a different file is called different, not unplayable");
});

test("an unknown stored size or length is not a reason to refuse", () => {
  assert.deepEqual(sameVideo({ size: 5 }, { sizeBytes: null, durationMs: null }, 1234), { ok: true });
  assert.deepEqual(sameVideo({ size: 5 }, { sizeBytes: null, durationMs: 5000 }, 9000), { ok: false, reason: "different_file" });
});

/* ------------------------------------------------------------------------------------------ the words */

test("the ruled sentence is SAM'S, verbatim, and the audio flow's words are reused as they are", () => {
  assert.equal(VIDEO_COPY.stays, "Your video stays on your device. Grasp keeps the sound and what it learned. Choose the file again to watch it.");
  assert.equal(VIDEO_COPY.chooseAgain, ORIGINAL_COPY.chooseAgain);
  assert.equal(VIDEO_COPY.chooseAgain, "Choose the file again");
  assert.equal(VIDEO_COPY.notTheSameFile, ORIGINAL_COPY.notTheSameFile);
});

test("a video that cannot be read says so naming video formats; too long names the video; silence has its own sentence", () => {
  assert.equal(SQUEEZE_COPY.unreadable, "Grasp can't read this file. Try MP4, MOV, M4A, MP3 or WAV.");
  assert.equal(squeezeErrorMessage(new UnreadableError(), "video"), SQUEEZE_COPY.unreadable);
  assert.equal(squeezeErrorMessage(new TooLongError(9e6), "video"), "This video is longer than two hours. Try a shorter one.");
  assert.equal(squeezeErrorMessage(new TooLongError(9e6)), "This audio is longer than two hours. Try a shorter one.", "audio is exactly as it was");
  assert.equal(squeezeErrorMessage(new TooLongError(9e6), "audio"), "This audio is longer than two hours. Try a shorter one.");
  const silent = squeezeErrorMessage(new NoSoundError(), "video");
  assert.equal(silent, "This file has no sound for Grasp to listen to.");
  assert.ok(new NoSoundError() instanceof UnreadableError, "nothing downstream that catches UnreadableError changes");
  assert.notEqual(silent, SQUEEZE_COPY.unreadable);
});

test("none of the video words say megabytes or apologise, and the new ones never speak of uploading the video", () => {
  for (const s of Object.values(VIDEO_COPY)) assert.ok(!/\bMB\b|megabyte|sorry|unfortunately/i.test(s), s);
  // `notTheSameFile` is the audio flow's own sentence ("the file you uploaded"), reused as ruled; the two that are new say nothing of uploading.
  for (const s of [VIDEO_COPY.stays, VIDEO_COPY.cannotPlay]) assert.ok(!/upload/i.test(s), s);
});

/* ------------------------------------------------------------------------------------------ nothing of the video is uploaded */

test("THE VIDEO IS NEVER UPLOADED: the upload screen puts the squeezed sound, the listening copy and a thumbnail on the wire, and never the file", () => {
  const s = read("../components/DocumentUpload.tsx");
  const uploads = [...s.matchAll(/uploadWithProgress\(([^)]*)\)/g)].map((m) => m[1].split(",")[2].trim());
  // CHANGED ON PURPOSE (11 Nov 2026, Record): a RECORDING (made in the Record tab, not a video) uploads through one helper (`send`: the recording as made, then the squeezed copy).
  // The video rule is untouched: the file a reader chose is still never the thing on the wire.
  // CHANGED ON PURPOSE (13 Nov 2026, pasted text): a pasted text uploads its own text as a blob, the second `blob`. The file a reader chose is still never on the wire for a video.
  // CHANGED ON PURPOSE (22 Nov 2026): a document or pasted text is sent from the held `h.blob` (one place, `sendDoc`), so Try again can retry it.
  assert.deepEqual(uploads.sort(), ["blob", "h.blob", "picture.blob", "squeezed.blob"].sort(), "document and pasted text: the held blob; audio/video: the squeezed blob; video: the thumbnail; recording: the one `send` helper");
  // The held document blob is uploaded in exactly one place, `sendDoc`, which a video never reaches; the audio path never names it and never uploads `file`.
  const docPath = s.slice(s.indexOf("const sendDoc = useCallback"), s.indexOf("const retry = useCallback"));
  assert.match(docPath, /uploadWithProgress\(t\.path, t\.token, h\.blob, \{ \.\.\.h\.options/);
  const audioPath = s.slice(s.indexOf("const runAudio = useCallback"), s.indexOf("const sendDoc = useCallback"));
  assert.ok(!/h\.blob/.test(audioPath), "the video path never sends the held document blob");
  assert.ok(!/uploadWithProgress\([^)]*,\s*file[,)]/.test(audioPath), "and never the file the reader chose");
  assert.match(s, /if \(isTimedUpload\(upload\.kind\)\) \{\s+const h: Held = \{ type: "audio", file[\s\S]*?await runAudio\(h\);\s+return;/, "a video leaves before the document path");
  const l = read("./listening-copy.ts");
  assert.match(l, /uploadWithProgress\(ticket\.path, ticket\.token, copy\.blob/, "the listening copy is the browser's own copy, not the file");
  const a = read("../app/(app)/actions.ts");
  const fn = a.slice(a.indexOf("export async function createAudioUpload"), a.indexOf("export async function finishThumbnailUpload"));
  assert.ok(!/original\.\$\{upload\.ext\}|video\.\$\{/.test(fn), "no path for the video file exists on the server");
  const create = a.slice(a.indexOf("export async function createUpload"), a.indexOf("export type AudioUploadTicket"));
  assert.match(create, /upload\.kind === "video"\) \{\s+return \{ ok: false/, "the document door refuses a video outright");
});

test("the local file is remembered in the tab and nowhere else: no storage, no cookie, no network", () => {
  const s = read("./local-media.ts");
  for (const bad of ["localStorage", "sessionStorage", "indexedDB", "document.cookie", "fetch(", "XMLHttpRequest", "uploadWithProgress", "FileReader", "arrayBuffer("]) {
    assert.ok(!s.includes(bad), `${bad} is not used`);
  }
  assert.match(s, /URL\.createObjectURL\(file\)/, "a blob: URL points at the File itself: nothing is read into memory");
});

test("the server keeps three objects for a video and says so: sound, listening copy, thumbnail, and removes all three", () => {
  const a = read("../app/(app)/actions.ts");
  assert.match(a, /thumbnail\.jpg/);
  assert.match(a, /source\.kind !== "video" \|\| !Number\.isFinite\(bytes\)/, "a thumbnail is only taken for a video");
  assert.match(a, /size !== bytes\) return \{ ok: false \}/, "set only when the object is there and exactly the size sent");
});

/* ------------------------------------------------------------------------------------------ what is INSIDE the copy (10 Nov 2026) */

test("every copy Grasp makes of a reader's file is sound only: the conversion discards video, and the finished bytes are opened and checked", () => {
  const s = read("./squeeze.ts");
  assert.match(s, /video: \{ discard: true \},/, "the conversion throws the picture away");
  const light = s.slice(s.indexOf("export async function squeezeWithWebCodecs"));
  assert.ok(light.indexOf("await assertAudioOnly(buffer, profile)") > light.indexOf("conversion.execute()"), "checked AFTER the copy is made, on what was produced");
  assert.ok(light.indexOf("await assertAudioOnly(buffer, profile)") < light.indexOf("return { blob: new Blob([buffer]"), "and BEFORE the bytes are handed on");
  assert.match(s, /getPrimaryVideoTrack\(\)\) !== null\) throw new PictureInCopyError\(\)/);
  assert.match(read("./squeeze-ffmpeg.ts"), /"-vn",/, "the heavy path (off) drops video too");
});

test("the guard's failure is OUR defect and never blamed on the reader's file", () => {
  const s = read("./squeeze.ts");
  assert.match(s, /class PictureInCopyError extends Error \{/);
  assert.ok(!/PictureInCopyError extends UnreadableError/.test(s), "a refusal here is not 'Grasp can't read this file'");
});

test("what is uploaded as the listening copy is the browser's own audio-only copy, and nothing else of the video is uploaded", () => {
  const l = read("./listening-copy.ts");
  assert.match(l, /const copy = await makeListeningCopy\(file\);/);
  assert.match(l, /uploadWithProgress\(ticket\.path, ticket\.token, copy\.blob,/);
  assert.equal([...l.matchAll(/uploadWithProgress\(/g)].length, 1, "one upload, of the copy");
  assert.match(l, /contentType: LISTEN\.mimeType/);
});
