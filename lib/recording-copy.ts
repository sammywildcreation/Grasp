/**
 * The words on the Record screens (11 Nov 2026), in one place so a test can hold each line to where it came from.
 *
 * SAM'S, verbatim from his frames `Record - before you start / in progress / barely hearing you / transcribing / transcription failed` (marked "frame"):
 * the heading and its line, the field's label and help, the mic check's "We can hear you" and its help, the button names, the status lines, the low-input
 * warning (heading and body), the reassurance line, and the two failure screens' lines. MINE, and flagged (marked "mine"): every state the frames do not
 * draw (permission refused, no microphone, the microphone in use, an unsupported browser, "can't hear you yet", Paused and Resume, the limit line, the
 * disconnected-microphone note, a recording too short to keep) and the sentences where a frame's own words would say something that is not true.
 */
export const RECORD_COPY = {
  // ---- before you start (frame) ----
  title: "Before you start",
  intro: "Two small things decide whether you get a usable transcript or a wasted hour.",
  subjectLabel: "What is this about?",
  subjectOptional: "Optional", // mine
  subjectPlaceholder: "Impact measurement — Week 3",
  subjectHelp:
    "A course or topic name. It teaches us the technical words and proper nouns before we hear them — which is exactly where transcription usually goes wrong.",
  micLabel: "Mic check",
  micHeard: "We can hear you",
  micNotHeard: "We can't hear you yet", // mine
  micAsking: "Waiting for your microphone…", // mine
  micHelp:
    "Say something now — the bars should move. Close to whoever is speaking gives the best result. From the back of a lecture hall, expect a rougher transcript.",
  start: "Start recording",

  // ---- the microphone cannot be used (mine, all of it: no frame draws these) ----
  deniedTitle: "Grasp can't use your microphone",
  deniedBody: "Access to it is blocked for this site. Allow the microphone in your browser's site settings, then try again.",
  noMicTitle: "No microphone found",
  noMicBody: "Plug one in, or check that the one you have is switched on, then try again.",
  busyTitle: "Your microphone is busy",
  busyBody: "Another app or tab is using it. Close that, then try again.",
  unsupportedTitle: "Grasp can't record in this browser",
  unsupportedBody: "Try Chrome, Edge or Safari.",
  tryAgain: "Try again",

  // ---- in progress (frame) ----
  tag: "Recording",
  clear: "We can hear you clearly",
  pause: "Pause",
  resume: "Resume", // mine
  paused: "Paused", // mine
  stop: "Stop and transcribe",
  reassurance: "Transcribing starts when you stop. Nothing is sent while you are still recording.",

  // ---- barely hearing you (frame) ----
  lowStatus: "We are barely picking anything up",
  lowTitle: "Move closer, or check nothing is covering the mic",
  lowBody:
    "We will keep recording either way — but at this level the transcript will be mostly gaps. Fixing it now costs you seconds. Finding out afterwards costs you the whole session.",

  // ---- the limit, a lost microphone, a recording with nothing in it (mine) ----
  limitSoon: "This recording stops by itself at two hours.",
  /**
   * WHY A RECORDING ENDED WITHOUT BEING STOPPED (11 Nov 2026; Sam blocked the microphone mid-recording and it "just stopped"), said on the screen that follows. The first
   * sentence is the reason; the tail is what is TRUE of the recording at that point, and is chosen by the screen, because "saved" is only said once the server confirmed it.
   */
  endNote: {
    limit: "This recording reached two hours, so it stopped there.",
    mic_lost: "The microphone disconnected, so the recording ends there.",
    mic_blocked: "Microphone access was blocked, so the recording ends there.",
  },
  endTail: {
    transcribing: "Everything recorded up to then is saved and is being transcribed.",
    saved: "Everything recorded up to then is saved.",
    here: "What was recorded is still here, in this tab.",
  },
  tooShort: "That was too short to keep. Nothing was recorded.",

  // ---- leaving mid-recording (mine; the browser's own prompt says its own words) ----
  leave: "You are still recording. If you leave now, the recording is lost.\n\nPress Cancel to stay and keep recording.",
  leaveSaving: "Your recording is not saved yet. If you leave now, it is lost.\n\nPress Cancel to stay until it is saved.",
} as const;

/** After Stop. The saving steps use the ruled upload words (`workingCopy`); these are the two screens the frames draw. */
export const RECORD_AFTER = {
  // ---- transcribing (frame, with the two changes below) ----
  transcribingTitle: "Transcribing",
  /**
   * FRAME: "About 2 minutes for a 47-minute recording. You can leave this screen — we will tell you when it is ready." Neither half is true of Grasp today:
   * no time has been measured, and nothing tells anyone anything when it is ready (there is no notification). This says what IS true, in the ruled working
   * line's own words ("A long recording takes a few minutes") and the one promise that holds: it is in the Library when it is ready.
   */
  transcribingLine: "Grasp is writing down every word. A long recording takes a few minutes. You can leave this screen: it will be in your Library when it is ready.", // mine, replaces the frame's
  leaveRunning: "Leave it running",
  savedLine: (clock: string) => `Recording saved — ${clock}. It was written to your library before transcription started, so it cannot be lost from here.`, // frame, with the real length

  // ---- transcription failed (frame) ----
  failedTitle: "Transcription didn't finish",
  failedLine: "Your recording is safe. It was saved at full length before we started, and it is in your library now.",
  failedMeta: (title: string, clock: string) => `${title}   ·   ${clock}   ·   saved to Library`,
  tryTranscribing: "Try transcribing again",
  play: "Play the recording",
  failedHelp: "If it fails a second time the audio is probably too quiet to process. You can still play it back and record a fresh one.",

  // ---- the recording could NOT be saved (mine: the frame's "safe" would be untrue here) ----
  notSavedTitle: "We couldn't save your recording",
  notSavedLine: "It is still here, in this tab. Try again before you close it.",
  retrySave: "Try saving again",
} as const;
