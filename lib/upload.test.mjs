import test from "node:test";
import assert from "node:assert/strict";
import { classifyForPill, PILL_COPY, VIDEO_ACCEPT, classifyUpload, isTimedKind, isTimedUpload, maxBytesFor, MAX_AUDIO_BYTES, MAX_UPLOAD_BYTES, AUDIO_ACCEPT } from "./upload.ts";

test("a PDF is a document, whatever its name, and is held to the document cap", () => {
  assert.deepEqual(classifyUpload("report.pdf", "application/pdf"), { kind: "document", ext: "pdf" });
  assert.deepEqual(classifyUpload("noname", "application/pdf"), { kind: "document", ext: "pdf" });
  assert.equal(maxBytesFor("document"), MAX_UPLOAD_BYTES);
  assert.equal(MAX_UPLOAD_BYTES, 50 * 1024 * 1024, "the PDF path is unchanged");
});

test("common audio is accepted by type, and its extension is what Groq will read", () => {
  const cases = [
    ["audio/mpeg", "mp3"], ["audio/mp3", "mp3"], ["audio/mp4", "m4a"], ["audio/x-m4a", "m4a"], ["audio/m4a", "m4a"],
    ["audio/wav", "wav"], ["audio/x-wav", "wav"], ["audio/wave", "wav"], ["audio/flac", "flac"], ["audio/x-flac", "flac"],
    ["audio/ogg", "ogg"], ["application/ogg", "ogg"],
  ];
  for (const [type, ext] of cases) assert.deepEqual(classifyUpload("x", type), { kind: "audio", ext }, type);
  // CHANGED ON PURPOSE (7 Nov 2026): this was `maxBytesFor("audio") === MAX_AUDIO_BYTES`. A reader may now bring audio of any size: it is squeezed
  // in the browser and the limit they meet is LENGTH (two hours). The 25 MB constant remains, as the limit on the SQUEEZED file.
  assert.equal(maxBytesFor("audio"), Number.POSITIVE_INFINITY);
  assert.equal(MAX_AUDIO_BYTES, 25 * 1024 * 1024);
});

test("a browser that reports no type, or a useless one, falls back to the extension", () => {
  assert.deepEqual(classifyUpload("Interview 2.M4A", ""), { kind: "audio", ext: "m4a" });
  assert.deepEqual(classifyUpload("a.flac", "application/octet-stream"), { kind: "audio", ext: "flac" });
  assert.deepEqual(classifyUpload("a.mp3", ""), { kind: "audio", ext: "mp3" });
});

// CHANGED ON PURPOSE (10 Nov 2026, video): video is accepted now, so it left this list; the same refusals stand for everything else.
test("anything else is not accepted, and nothing is guessed: no documents but PDF", () => {
  for (const [name, type] of [["a.docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"], ["a.txt", "text/plain"], ["noext", ""]]) {
    assert.equal(classifyUpload(name, type), null, `${name} ${type}`);
  }
});

test("the audio picker offers types and extensions", () => {
  assert.ok(AUDIO_ACCEPT.includes("audio/mpeg") && AUDIO_ACCEPT.includes(".m4a"));
  // CHANGED ON PURPOSE (10 Nov 2026, the two pills): the two pills each have their own picker: the audio one offers no video, and the video one offers only video.
  assert.ok(!AUDIO_ACCEPT.includes("video"), "the audio pill's picker offers no video");
  for (const t of ["video/mp4", "video/quicktime", "video/webm", ".mp4", ".mov", ".webm", ".m4v"]) assert.ok(VIDEO_ACCEPT.includes(t), t);
  assert.ok(!VIDEO_ACCEPT.includes("audio/") && !VIDEO_ACCEPT.includes(".mp3") && !VIDEO_ACCEPT.includes(".m4a"), "and the video pill's offers no audio");
});

// Video (10 Nov 2026).
test("video is accepted by type or by extension, and an audio type stays audio", () => {
  assert.deepEqual(classifyUpload("clip.mp4", "video/mp4"), { kind: "video", ext: "mp4" });
  assert.deepEqual(classifyUpload("clip.mov", "video/quicktime"), { kind: "video", ext: "mov" });
  assert.deepEqual(classifyUpload("clip.webm", "video/webm"), { kind: "video", ext: "webm" });
  assert.deepEqual(classifyUpload("Screen Recording.MOV", ""), { kind: "video", ext: "mov" });
  assert.deepEqual(classifyUpload("a.m4v", "application/octet-stream"), { kind: "video", ext: "m4v" });
  // audio/mp4 is an M4A: the type is trusted first, so it is never taken for a video.
  assert.deepEqual(classifyUpload("talk.mp4", "audio/mp4"), { kind: "audio", ext: "m4a" });
  // An extension alone says video; a "video" with no picture is stored as audio by the upload (the browser looks), never guessed here.
  // A webm that says it is audio is audio (the pills depend on it); a bare ".webm" with no type is still taken for video.
  assert.deepEqual(classifyUpload("x.webm", "audio/webm"), { kind: "audio", ext: "webm" });
  assert.deepEqual(classifyUpload("x.webm", ""), { kind: "video", ext: "webm" });
  // By type alone, with no extension to fall back on: each container's own type is enough.
  assert.deepEqual(classifyUpload("clip", "video/quicktime"), { kind: "video", ext: "mov" });
  assert.deepEqual(classifyUpload("clip", "video/mp4"), { kind: "video", ext: "mp4" });
  assert.deepEqual(classifyUpload("clip", "video/x-m4v"), { kind: "video", ext: "m4v" });
  assert.deepEqual(classifyUpload("clip", "video/webm"), { kind: "video", ext: "webm" });
});

test("video has no byte limit, like audio: the limit is length", () => {
  assert.equal(maxBytesFor("video"), Number.POSITIVE_INFINITY);
  assert.equal(isTimedUpload("video") && isTimedUpload("audio") && !isTimedUpload("document"), true);
  assert.equal(isTimedKind("video") && isTimedKind("audio") && !isTimedKind("document") && !isTimedKind(null), true);
});

// The two pills (10 Nov 2026): each takes only its own kind and says so plainly if given the other.
test("the Video pill takes video and refuses audio; the Audio pill takes audio and refuses video", () => {
  assert.deepEqual(classifyForPill("clip.mp4", "video/mp4", "video"), { ok: true, upload: { kind: "video", ext: "mp4" } });
  assert.deepEqual(classifyForPill("talk.mp3", "audio/mpeg", "audio"), { ok: true, upload: { kind: "audio", ext: "mp3" } });
  assert.deepEqual(classifyForPill("talk.mp3", "audio/mpeg", "video"), { ok: false, reason: "wrong_kind", actual: "audio" });
  assert.deepEqual(classifyForPill("clip.mov", "video/quicktime", "audio"), { ok: false, reason: "wrong_kind", actual: "video" });
  assert.deepEqual(classifyForPill("Screen.MOV", "", "audio"), { ok: false, reason: "wrong_kind", actual: "video" }, "by extension too");
  assert.deepEqual(classifyForPill("a.docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "video"), { ok: false, reason: "unsupported" });
  assert.deepEqual(classifyForPill("a.pdf", "application/pdf", "audio"), { ok: false, reason: "unsupported" }, "a document is neither pill's");
});

test("every accepted type belongs to exactly one pill, and an audio-typed webm is the Audio pill's", () => {
  for (const [name, type] of [["a.mp3", "audio/mpeg"], ["a.m4a", "audio/mp4"], ["a.wav", "audio/wav"], ["a.flac", "audio/flac"], ["a.ogg", "audio/ogg"], ["a.mp4", "video/mp4"], ["a.mov", "video/quicktime"], ["a.webm", "video/webm"], ["a.m4v", "video/x-m4v"], ["a.webm", "audio/webm"]]) {
    const v = classifyForPill(name, type, "video");
    const a = classifyForPill(name, type, "audio");
    assert.equal(Number(v.ok) + Number(a.ok), 1, `${name} ${type}`);
  }
  assert.equal(classifyForPill("x.webm", "audio/webm", "audio").ok, true);
});

test("the words for a wrong file say what it is and which pill to press, and the format lines name only their own kind", () => {
  assert.equal(PILL_COPY.video.gotAudio, "That's an audio file. Use Upload Audio for it.");
  assert.equal(PILL_COPY.audio.gotVideo, "That's a video file. Use Upload Video for it.");
  assert.ok(!/MP3|M4A|WAV|FLAC|OGG/.test(PILL_COPY.video.formats));
  assert.ok(!/MP4|MOV|WEBM/.test(PILL_COPY.audio.formats));
});
