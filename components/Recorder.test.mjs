/**
 * The recorder and what happens at Stop (Record, 11 Nov 2026). The behaviour is driven in a real browser by `npm run check:recording-ui` (real MediaRecorder, a fake
 * microphone playing real speech); what is pinned here is what must stay true of the SOURCE, so a change that breaks a promise fails `verify` and not a person.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { RECORD_AFTER, RECORD_COPY } from "../lib/recording-copy.ts";
import { formatClock } from "../lib/recording.ts";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const recorder = read("./Recorder.tsx");
const upload = read("./DocumentUpload.tsx");
const code = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");

/* ------------------------------------------------------------------------------------------ nothing is sent while recording */

test("NOTHING IS SENT WHILE RECORDING: the recorder imports no server, no storage, no network, and calls no fetch (the reassurance line is true because of this)", () => {
  const c = code(recorder);
  for (const bad of ["@/app/", "actions", "supabase", "createClient", "fetch(", "XMLHttpRequest", "sendBeacon", "WebSocket", "uploadToSignedUrl", "uploadWithProgress", "EventSource"]) {
    assert.ok(!c.includes(bad), `Recorder.tsx must not contain ${bad}`);
  }
  // The only things it hands on are the blob and the facts about it, to its owner, and only on Stop.
  assert.equal([...c.matchAll(/onFinish\(/g)].length, 1, "one call, in the recorder's own onstop");
  assert.match(c, /mr\.onstop = \(\) => \{[\s\S]*onFinish\(\{/);
});

/* ------------------------------------------------------------------------------------------ Sam's words, verbatim */

test("SAM'S WORDS, VERBATIM, from his frames: the reassurance line and the low-input warning", () => {
  assert.equal(RECORD_COPY.reassurance, "Transcribing starts when you stop. Nothing is sent while you are still recording.");
  assert.equal(RECORD_COPY.lowStatus, "We are barely picking anything up");
  assert.equal(RECORD_COPY.lowTitle, "Move closer, or check nothing is covering the mic");
  assert.equal(
    RECORD_COPY.lowBody,
    "We will keep recording either way — but at this level the transcript will be mostly gaps. Fixing it now costs you seconds. Finding out afterwards costs you the whole session.",
  );
});

test("the before-you-start and in-progress words are the frames', verbatim", () => {
  assert.equal(RECORD_COPY.title, "Before you start");
  assert.equal(RECORD_COPY.intro, "Two small things decide whether you get a usable transcript or a wasted hour.");
  assert.equal(RECORD_COPY.subjectLabel, "What is this about?");
  assert.equal(RECORD_COPY.subjectPlaceholder, "Impact measurement — Week 3");
  assert.equal(
    RECORD_COPY.subjectHelp,
    "A course or topic name. It teaches us the technical words and proper nouns before we hear them — which is exactly where transcription usually goes wrong.",
  );
  assert.equal(RECORD_COPY.micLabel, "Mic check");
  assert.equal(RECORD_COPY.micHeard, "We can hear you");
  assert.equal(
    RECORD_COPY.micHelp,
    "Say something now — the bars should move. Close to whoever is speaking gives the best result. From the back of a lecture hall, expect a rougher transcript.",
  );
  assert.equal(RECORD_COPY.start, "Start recording");
  assert.equal(RECORD_COPY.tag, "Recording");
  assert.equal(RECORD_COPY.clear, "We can hear you clearly");
  assert.equal(RECORD_COPY.pause, "Pause");
  assert.equal(RECORD_COPY.stop, "Stop and transcribe");
});

test("the failure screen's words are the frame's, verbatim", () => {
  assert.equal(RECORD_AFTER.failedTitle, "Transcription didn't finish");
  assert.equal(RECORD_AFTER.failedLine, "Your recording is safe. It was saved at full length before we started, and it is in your library now.");
  assert.equal(RECORD_AFTER.failedMeta("Impact measurement — Week 3", "47:12"), "Impact measurement — Week 3   ·   47:12   ·   saved to Library");
  assert.equal(RECORD_AFTER.tryTranscribing, "Try transcribing again");
  assert.equal(RECORD_AFTER.play, "Play the recording");
  assert.equal(RECORD_AFTER.failedHelp, "If it fails a second time the audio is probably too quiet to process. You can still play it back and record a fresh one.");
  assert.equal(RECORD_AFTER.transcribingTitle, "Transcribing");
  assert.equal(RECORD_AFTER.leaveRunning, "Leave it running");
  assert.equal(RECORD_AFTER.savedLine("47:12"), "Recording saved — 47:12. It was written to your library before transcription started, so it cannot be lost from here.");
});

test("WHERE THE FRAME WOULD SAY SOMETHING UNTRUE it is not used: no time estimate, no 'we will tell you', and no chapter list nobody could fill honestly", () => {
  const line = RECORD_AFTER.transcribingLine;
  assert.ok(!/\d+ minutes? for/.test(line) && !/we will tell you/i.test(line), line);
  assert.match(line, /in your Library when it is ready/);
  const screens = read("./RecordingScreens.tsx");
  assert.ok(!/Queued|Transcribing…/.test(code(screens)), "no chapter-by-chapter status: chapters are written after the whole transcript, so none is ever 'in progress'");
});

test("the states the frames do not draw are named as ours, and none says 'safe' about a recording that is not saved", () => {
  for (const k of ["deniedTitle", "deniedBody", "noMicTitle", "noMicBody", "busyTitle", "busyBody", "unsupportedTitle", "unsupportedBody"]) assert.ok(RECORD_COPY[k].length > 5, k);
  assert.ok(!/safe|saved/i.test(RECORD_AFTER.notSavedTitle + RECORD_AFTER.notSavedLine.replace(/It is still here/, "")), "the not-saved screen never claims the recording is safe or saved");
  assert.match(RECORD_AFTER.notSavedLine, /still here, in this tab/);
});

/* ------------------------------------------------------------------------------------------ the recorder's rules */

test("it WARNS, it never stops: the low-input path changes what is drawn and calls nothing that ends the recording", () => {
  const c = code(recorder);
  const lowSet = c.slice(c.indexOf("setLow((l) =>"), c.indexOf("setLow((l) =>") + 260);
  assert.ok(!/finish\(|stop\(|mr\./.test(lowSet), "the low-input state is only drawn");
  assert.match(c, /\{low && phase === "recording" \? \(/, "and is shown only while recording");
});

test("a pause is not in the recording: the clock stops and the recorder's own pause leaves no gap", () => {
  assert.match(recorder, /accumulated\.current = recordedMs\(\);\s+segStart\.current = null;\s+mr\.pause\(\);/);
  assert.match(recorder, /segStart\.current = performance\.now\(\);\s+mr\.resume\(\);/);
  assert.match(recorder, /if \(phaseRef\.current !== "paused"\) tracker\.current\.push\(clock, db\);/, "and a paused tracker hears nothing (it has no clock to advance)");
});

test("TWO HOURS: it stops by itself, KEEPS what it has, and says it is coming", () => {
  assert.match(recorder, /if \(\(phase === "recording" \|\| phase === "paused"\) && elapsed >= RECORDING_MAX_MS\) finish\("limit"\);/);
  assert.match(recorder, /elapsed >= RECORDING_MAX_MS - RECORDING_WARN_BEFORE_MS/);
  assert.match(upload, /reason: FinishedRecording\["reason"\]/, "the reason travels to the screen after Stop");
  // CHANGED ON PURPOSE (11 Nov 2026, a blocked microphone must not just stop): the notes moved into `RECORD_COPY.endNote` / `endTail`, chosen per screen so that "saved" is only said when it is true.
  assert.match(read("./RecordingScreens.tsx"), /RECORD_COPY\.endNote\[reason\]/);
  assert.equal(RECORD_COPY.endNote.limit, "This recording reached two hours, so it stopped there.");
});

test("losing the microphone ends the recording but KEEPS what was recorded", () => {
  assert.match(recorder, /t\.onended = \(\) => \{\s+if \(phaseRef\.current === "recording" \|\| phaseRef\.current === "paused"\) finish\("mic_lost"\);/);
  assert.match(recorder, /mr\.onerror = \(\) => finish\("mic_lost"\);/);
  assert.match(read("./RecordingScreens.tsx"), /reason === "stopped" \? null/, "the reader pressing Stop gets no note: only an end they did not ask for is explained");
});

test("an empty or sub-second recording is never handed to the upload", () => {
  assert.match(recorder, /if \(blob\.size === 0 \|\| durationMs < 1000\) \{[\s\S]*RECORD_COPY\.tooShort[\s\S]*return;/);
});

test("the screen is kept awake while recording where the browser allows, and asked again when it comes back", () => {
  assert.match(recorder, /wl\?\.request\("screen"\)/);
  assert.match(recorder, /document\.addEventListener\("visibilitychange", onVisible\)/);
  assert.match(recorder, /\} catch \{\s+wakeLock\.current = null;/, "a nicety, never a requirement");
});

test("LEAVING IS ASKED ABOUT while recording, paused, and while it is being finished", () => {
  assert.match(recorder, /useLeaveGuard\(live \|\| phase === "finishing", RECORD_COPY\.leave\);/);
  // CHANGED ON PURPOSE (11 Nov 2026, Stop must not ask): the rules moved from the hook into one shared controller (`lib/leave-guard.ts`), so a hand-off between holders never lets go.
  const guard = read("../lib/leave-guard.ts");
  assert.match(guard, /addEventListener\("beforeunload"/);
  assert.match(guard, /addEventListener\("click", onClick, true\)/, "in-app links, in the capture phase so the router never sees the click");
  assert.match(guard, /addEventListener\("popstate"/, "and the Back button");
  assert.equal([...guard.matchAll(/history\.pushState\(SENTINEL/g)].length, 2, "once when it turns on, once when the reader stays");
  assert.ok(guard.indexOf("history.pushState(SENTINEL") < guard.indexOf('doc.addEventListener("click"'), "the sentinel is in place before the guard listens");
  assert.match(guard, /if \(!env\.confirm\(message\(\)\)\) \{\s+e\.preventDefault\(\);\s+e\.stopPropagation\(\);/, "refusing cancels the navigation");
  assert.match(guard, /\} else \{\s+env\.history\.pushState\(SENTINEL, "", env\.location\.href\);/, "and staying from Back puts the sentinel back");
});

test("the mic check asks on arrival and the same stream is the one recorded: the microphone is not asked twice", () => {
  assert.match(recorder, /getUserMedia\(\{ audio: RECORDER_AUDIO_CONSTRAINTS \}\)/);
  assert.equal([...code(recorder).matchAll(/getUserMedia\(/g)].length, 1);
  assert.match(recorder, /new MediaRecorder\(s, \{/);
});

test("the recorder is asked for the rate the plan assumes", () => {
  assert.match(recorder, /audioBitsPerSecond: RECORDING_BITRATE/);
});

/* ------------------------------------------------------------------------------------------ what happens at Stop */

test("THE ORDER AFTER STOP: the recording AS MADE first, CONFIRMED, then 'saved'; then the transcription copy; then transcription, with the listening copy behind it", () => {
  const h = upload.slice(upload.indexOf("const handleRecording = useCallback"), upload.indexOf("useLeaveGuard(unsaved"));
  const at = (needle) => {
    const i = h.indexOf(needle);
    assert.ok(i > -1, needle);
    return i;
  };
  const order = [
    at("createRecordingUpload({"),
    at("await send(ticket.raw, rec.blob, rec.blob.type)"),
    at("confirmRecordingSaved(ticket.sourceId, rec.blob.size)"),
    at("setSaved(true)"),
    at("await squeezeAudio(rec.blob"),
    at("await send(ticket.transcribe, copy.blob, SQUEEZE.mimeType)"),
    at("prepareListeningCopy(ticket.sourceId, rec.blob, ticket.original)"),
    at('setStatus("processing")'),
    at("setSourceId(ticket.sourceId)"),
  ];
  assert.deepEqual(order, [...order].sort((a, b) => a - b), "in this order");
  assert.ok(!/await prepareListeningCopy\(/.test(h), "the listening copy is behind transcription, as for audio");
  assert.ok(h.indexOf("setSaved(true)") < h.indexOf("await squeezeAudio("), "SAVED BEFORE ANYTHING IS DONE TO IT: a squeeze that fails cannot lose the recording");
});

test("the transcription copy is the squeezed one by default; the recording as made goes to Groq only if the plan (the switch) says so", () => {
  const h = upload.slice(upload.indexOf("const handleRecording = useCallback"), upload.indexOf("useLeaveGuard(unsaved"));
  assert.match(h, /const plan = planTranscription\(\{ size: rec\.blob\.size, type: rec\.blob\.type \}\);/);
  assert.match(h, /if \(plan\.from === "squeezed" && ticket\.transcribe\) \{/);
  assert.equal([...h.matchAll(/squeezeAudio\(/g)].length, 1, "one squeeze");
  assert.match(h, /if \(ticket\.raw\) \{/, "the raw recording is uploaded whenever the browser named a type for it");
});

test("'safe' and 'saved' are said only after the server confirmed it; a failure before that says the recording is still in the tab and the ghost source is removed", () => {
  const h = upload.slice(upload.indexOf("const handleRecording = useCallback"), upload.indexOf("useLeaveGuard(unsaved"));
  assert.equal([...h.matchAll(/setSaved\(true\)/g)].length, 2, "once for the raw recording, once for a type that has no raw object (the squeezed copy then IS the recording)");
  assert.ok(h.indexOf("setSaved(true)") > h.indexOf("confirmRecordingSaved("), "set only after a confirmation");
  assert.match(h, /if \(orphan && !confirmed\) void deleteSource\(orphan\)/, "a source whose recording never arrived does not stay in the Library, and one that was saved is never removed");
  assert.match(upload, /state=\{status === "failed" \? \(saved \? "failed" : "not_saved"\) : "transcribing"\}/, "the frame's 'safe' screen is only for a saved recording");
  assert.match(upload, /useLeaveGuard\(unsaved, RECORD_COPY\.leaveSaving\);/, "and leaving is asked about until it is saved");
});

test("a failed transcription is retried with the call that started it, on the same source", () => {
  assert.match(upload, /onTryTranscribing=\{\(\) => void resume\(\)\}/);
  assert.match(upload, /const started = await startTranscription\(sourceId\);/);
});

test("the clock on the screens is the recorded time", () => {
  assert.equal(formatClock(2832000), "47:12");
  assert.match(upload, /clock=\{formatClock\(recorded\.durationMs\)\}/);
});

/* ------------------------------------------------------------------------------------------ the server's side of Stop */

const actions = read("../app/(app)/actions.ts");
const createFn = actions.slice(actions.indexOf("export async function createRecordingUpload"), actions.indexOf("/**\n * Is the recording REALLY on the server?"));

test("a recording is a source of kind 'recording' that carries the subject (the first thing ever to fill subject_hint), its size and its type", () => {
  assert.match(createFn, /kind: "recording",/);
  assert.match(createFn, /subject_hint: subject \|\| null,/, "empty is null: the field is optional");
  assert.match(createFn, /const subject = cleanSubject\(input\.subject\);/);
  assert.match(createFn, /size_bytes: bytes,/);
  assert.match(createFn, /mime_type: mimeType \|\| null,/);
  assert.match(createFn, /original_state: "uploading",/, "its listening copy is tracked exactly as audio's is");
});

test("three objects, raw FIRST in the order they are used, and the raw one is remembered so deleting the source removes it", () => {
  assert.match(createFn, /const rawPath = ext \? `\$\{base\}\/recording\.\$\{ext\}` : null;/);
  assert.match(createFn, /const squeezedPath = `\$\{base\}\/squeezed\.\$\{SQUEEZE\.extension\}`;/);
  assert.match(createFn, /const listenPath = `\$\{base\}\/listen\.\$\{LISTEN\.extension\}`;/);
  assert.match(createFn, /storage_path: listenPath, transcribe_path: transcribePath, raw_path: from === "squeezed" \? rawPath : null/);
  assert.match(createFn, /const transcribePath = from === "raw" \? \(rawPath as string\) : squeezedPath;/, "transcription reads the squeezed copy unless the switch says the recording itself");
  assert.match(actions, /raw_path\]\.filter/, "and the delete removes it");
});

test("the two-hour cap is checked on the server too, with the same constant, and a type it cannot name is refused only when it would have to be read", () => {
  assert.match(createFn, /durationMs > RECORDING_MAX_MS \+ 2000\) return \{ ok: false/);
  assert.match(createFn, /if \(from === "raw" && !ext\) return \{ ok: false, error: "That recording is in a format Grasp cannot read\." \};/);
  assert.match(createFn, /if \(!Number\.isFinite\(bytes\) \|\| bytes <= 0\) return \{ ok: false, error: "That recording is empty\." \};/);
});

test("a source row whose uploads could not be signed is removed, so a failed start leaves no ghost", () => {
  assert.match(createFn, /await supabase\.from\("sources"\)\.delete\(\)\.eq\("id", source\.id\);\s+return \{ ok: false, error: raw\?\.error/);
});

test("'saved' is confirmed against the object itself: the raw one when there is one, else the transcription copy, and only if it is the size that was sent", () => {
  const confirm = actions.slice(actions.indexOf("export async function confirmRecordingSaved"), actions.indexOf("export async function finishThumbnailUpload"));
  assert.match(confirm, /const path = source\?\.raw_path \?\? source\?\.transcribe_path \?\? null;/);
  assert.match(confirm, /source\?\.kind !== "recording"\) return \{ ok: false \};/);
  assert.match(confirm, /Boolean\(object\) && typeof size === "number" && size === bytes/);
});

test("'recording' joined the predicates that ask whether a source has a transcript and times, and only those", () => {
  assert.match(read("../lib/upload.ts"), /isTimedKind = \(kind: string \| null \| undefined\): boolean => kind === "audio" \|\| kind === "video" \|\| kind === "recording";/);
  assert.match(read("../supabase/functions/_shared/transcript-units.ts"), /kind === "audio" \|\| kind === "video" \|\| kind === "recording"; \/\/ one place/);
  assert.ok(!/isTimedUpload = [^;]*recording/.test(read("../lib/upload.ts")), "an UPLOAD is never a recording: the Record tab is the only door");
});

test("the Record tab is live and the Audio & video tab is not changed by it", () => {
  // CHANGED ON PURPOSE (14 Nov 2026): the tabs are the frame's underline bar (`UploadTabs`); Record is its third tab, with the mic icon.
  assert.match(read("./UploadTabs.tsx"), /value: "record", label: "Record", icon: "mic-02"/);
  assert.ok(!/Record, not available yet/.test(upload), "the disabled stand-in is gone");
  assert.match(upload, /if \(tab === "record"\) \{\s+return \(/);
  assert.match(upload, /<Recorder onFinish=\{\(rec\) => void handleRecording\(rec\)\} browserCanRecord=\{audioHere !== "no"\} \/>/);
});

/* ------------------------------------------------------------------------------------------ a microphone that goes away mid-recording (11 Nov 2026) */

test("A STOP NOBODY ASKED FOR is the microphone going away: it keeps what was recorded, takes the time from the clock, and names the reason", () => {
  assert.match(recorder, /const stopRequested = useRef\(false\);/);
  assert.match(recorder, /stopRequested\.current = true;\s+accumulated\.current = recordedMs\(\);/, "set by OUR stop (Stop, the cap) and nothing else");
  assert.match(recorder, /stopRequested\.current = false;\s+accumulated\.current = 0;/, "and cleared by a new recording");
  assert.match(recorder, /const unrequested = !stopRequested\.current;\s+if \(unrequested\) \{\s+accumulated\.current = recordedMs\(\);\s+segStart\.current = null;/, "a recorder that stopped itself never had its clock stopped: it is stopped here");
  assert.match(recorder, /if \(!unrequested\) return handOn\(finishReason\.current\);\s+void micEndedReason\(\)\.then\(handOn\);/, "and it is HANDED ON, not dropped");
  assert.match(recorder, /status\.state === "denied" \? "mic_blocked" : "mic_lost"/, "blocked is told apart from unplugged by the permission itself");
  assert.match(recorder, /\} catch \{\s+return "mic_lost";/, "a browser that cannot say is 'disconnected'");
});

test("each ending the reader did not ask for is explained, with a tail that is TRUE on that screen: 'saved' only once the server confirmed it", () => {
  const w = RECORD_COPY.endNote;
  assert.equal(w.mic_blocked, "Microphone access was blocked, so the recording ends there.");
  assert.equal(w.mic_lost, "The microphone disconnected, so the recording ends there.");
  assert.ok(/saved/.test(RECORD_COPY.endTail.transcribing) && /being transcribed/.test(RECORD_COPY.endTail.transcribing));
  assert.ok(/saved/.test(RECORD_COPY.endTail.saved) && !/transcribed/.test(RECORD_COPY.endTail.saved), "a failed transcription is not 'being transcribed'");
  assert.ok(!/saved|transcribed/.test(RECORD_COPY.endTail.here), "before the save is confirmed it says only that it is still in the tab");
  const s = read("./RecordingScreens.tsx");
  assert.match(s, /noteFor\("here"\)/, "not saved yet");
  assert.match(s, /noteFor\("saved"\)/, "saved, transcription failed");
  assert.match(s, /noteFor\("transcribing"\)/, "saved and being transcribed");
});
