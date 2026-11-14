import test from "node:test";
import assert from "node:assert/strict";
import { classifyForPill, PILL_COPY, VIDEO_ACCEPT, classifyUpload, isTimedKind, isTimedUpload, maxBytesFor, maxBytesForUpload, documentHasParts, documentOverSizeMessage, DOCUMENT_ACCEPT, DOCUMENT_FORMATS, DOCUMENT_UNSUPPORTED, MAX_AUDIO_BYTES, MAX_UPLOAD_BYTES, MAX_DOCX_BYTES, MAX_TXT_BYTES, AUDIO_ACCEPT } from "./upload.ts";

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

// CHANGED ON PURPOSE (10 Nov 2026, video; 13 Nov 2026, DOCX and TXT): video, then Word and text files, are accepted now, so they left this list; the same
// refusals stand for everything else, and nothing is guessed. An older .doc, a Pages file, RTF and markdown are NOT taken.
test("anything else is not accepted, and nothing is guessed", () => {
  for (const [name, type] of [["a.doc", "application/msword"], ["a.rtf", "application/rtf"], ["a.pages", ""], ["a.md", "text/markdown"], ["a.odt", ""], ["noext", ""]]) {
    assert.equal(classifyUpload(name, type), null, `${name} ${type}`);
  }
});

test("a Word file and a text file are documents with PARTS; only a PDF has pages", () => {
  const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  assert.deepEqual(classifyUpload("a.docx", DOCX), { kind: "document", ext: "docx" });
  assert.deepEqual(classifyUpload("a.txt", "text/plain"), { kind: "document", ext: "txt" });
  // A browser may call a .docx a zip or nothing, and a .txt nothing: the extension is the fallback, as for audio.
  assert.deepEqual(classifyUpload("Report.DOCX", "application/zip"), { kind: "document", ext: "docx" });
  assert.deepEqual(classifyUpload("Report.docx", ""), { kind: "document", ext: "docx" });
  // The type alone is enough when the name has no extension (a file from a share sheet): only the type can say it is Word.
  assert.deepEqual(classifyUpload("Report", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"), { kind: "document", ext: "docx" });
  assert.deepEqual(classifyUpload("Notes", "text/plain"), { kind: "document", ext: "txt" });
  assert.deepEqual(classifyUpload("notes.TXT", ""), { kind: "document", ext: "txt" });
  assert.deepEqual(classifyUpload("notes.txt", "application/octet-stream"), { kind: "document", ext: "txt" });
  // The type is trusted first: a file that SAYS text/plain is read as text, whatever it is called.
  assert.deepEqual(classifyUpload("a.docx", "text/plain"), { kind: "document", ext: "txt" });
  assert.equal(documentHasParts({ kind: "document", ext: "pdf" }), false);
  assert.equal(documentHasParts({ kind: "document", ext: "docx" }), true);
  assert.equal(documentHasParts({ kind: "document", ext: "txt" }), true);
  assert.equal(documentHasParts({ kind: "audio", ext: "mp3" }), false);
  assert.equal(documentHasParts({ kind: "video", ext: "mp4" }), false);
});

test("each document has its own ceiling, and its refusal names it truthfully", () => {
  assert.equal(maxBytesForUpload({ kind: "document", ext: "pdf" }), 50 * 1024 * 1024);
  assert.equal(maxBytesForUpload({ kind: "document", ext: "docx" }), 20 * 1024 * 1024);
  assert.equal(maxBytesForUpload({ kind: "document", ext: "txt" }), 5 * 1024 * 1024);
  assert.equal(maxBytesForUpload({ kind: "audio", ext: "mp3" }), Number.POSITIVE_INFINITY);
  assert.equal(maxBytesForUpload({ kind: "video", ext: "mp4" }), Number.POSITIVE_INFINITY);
  assert.equal(documentOverSizeMessage({ kind: "document", ext: "pdf" }), "That file is over 50MB.");
  assert.equal(documentOverSizeMessage({ kind: "document", ext: "docx" }), "That file is over 20MB.");
  assert.equal(documentOverSizeMessage({ kind: "document", ext: "txt" }), "That file is over 5MB.");
  // The numbers in the words are the numbers enforced.
  assert.match(documentOverSizeMessage({ kind: "document", ext: "docx" }), new RegExp(`${MAX_DOCX_BYTES / 1024 / 1024}MB`));
  assert.match(documentOverSizeMessage({ kind: "document", ext: "txt" }), new RegExp(`${MAX_TXT_BYTES / 1024 / 1024}MB`));
});

test("the picker offers all three documents by type and by extension, and the box says so, with the real limits", () => {
  for (const t of ["application/pdf", "text/plain", ".docx", ".txt", ".pdf", "wordprocessingml.document"]) assert.ok(DOCUMENT_ACCEPT.includes(t), t);
  assert.ok(!/\.doc(,|$)|rtf|audio|video/.test(DOCUMENT_ACCEPT), "nothing the build cannot read");
  assert.match(DOCUMENT_UNSUPPORTED, /PDF, DOCX or TXT/, "a file the box cannot read is told what it CAN take, not audio formats");
  // CHANGED ON PURPOSE (13 Nov 2026, Sam's ruling on the cap): ONE plain phrase, one unit. 20MB is what Word and text are held to by size; a PDF is allowed up to 50MB.
  assert.equal(DOCUMENT_FORMATS, "PDF, DOCX or TXT. Up to 20MB, or 5MB for text.");
  assert.ok(!/characters/.test(DOCUMENT_FORMATS), "two units in one breath is what this replaced");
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
