/**
 * Squeezing audio in the browser before it is uploaded (audio slice two, 7 Nov 2026).
 *
 * WHY. Transcription runs on Groq, which downsamples everything to 16 kHz mono and takes a file up to 25 MB. A 37-minute recording
 * was refused for its SIZE and the reader had to shrink it on a third-party website. The size limit goes; the limit a reader meets
 * is LENGTH (two hours). What goes up for the machine to read is a speech-bitrate copy; the original follows in the background for
 * the PLAYER (`lib/original-upload.ts`).
 *
 * TWO WAYS TO GET AUDIO OUT OF A FILE IN A BROWSER, decided and measured before this was built (CLAUDE.md "Audio slice two"):
 *   - WebCodecs, through Mediabunny (~0.15 MB brotli): the browser's own decoders and encoder, reading the file lazily from the Blob
 *     in slices, so a two-hour file never sits in memory. Chrome, Edge, Opera, Samsung Internet and Android Chrome from 94, Firefox
 *     desktop from 130, Safari from 26. Nigeria mobile (StatCounter, Oct 2026): Chrome 68%, Opera 19%, Safari 9%, Samsung 1%.
 *   - ffmpeg compiled to WebAssembly: ~9.3 MB brotli (32 MB raw) on the FIRST upload of whoever needs it, single-threaded, GPL-built.
 *     `lib/squeeze-ffmpeg.ts`. Used only when the light path cannot decode the file or this browser cannot encode Opus.
 *
 * THE FFMPEG PATH IS OFF (Sam's ruling, 9 Nov 2026): `FFMPEG_FALLBACK_ENABLED` below is false. It would serve browsers WebCodecs misses
 * (on Nigerian mobile essentially Firefox on Android, 0.6%) at the price of a silent 9 MB download on someone's first upload and a GPL
 * question in a product that is going to be pitched. The code stays, behind the flag; shipping it is that one constant. A browser that
 * cannot run WebCodecs is told so BEFORE a file is chosen (`canOpenAudioHere`), and the sentence blames the browser, not the file.
 *
 * WHAT IS PRODUCED: mono, 16 kHz (what Groq transcribes at), Opus at 24 kbps, in an OGG container. Groq lists ogg and webm among its
 * accepted types and does not list bare Opus, so Opus sits in Ogg. 24 kbps of speech is three kilobytes a second: two hours is about
 * 22 MB, under the 25 MB cap. That is a budget this file checks (`fitsGroq`), never assumes.
 */

/** A kind of audio file Grasp makes in the browser: what it is and how it is wrapped. */
export type AudioProfile = {
  sampleRate: number;
  channels: number;
  bitrate: number;
  codec: "opus";
  extension: string;
  mimeType: string;
  container: "ogg" | "webm";
  /**
   * What the container's framing adds on top of the bitrate, as a multiplier, MEASURED in a real Chrome (`npm run check:squeeze`) and
   * rounded up so the estimate is never below what an encode really weighs. Ogg: two hours came to 20.3 MB against 21.6 MB of audio.
   * WebM is heavier: a block header on every 20 ms packet, so it costs more the lower the bitrate (measured 1.09 at 24 kbps, 1.08 at
   * 28 and 32), and 1.10 covers all three.
   */
  overhead: number;
};

/** The copy a machine reads (Groq). One place; the Edge Function reads the extension from the stored path. */
export const SQUEEZE = {
  sampleRate: 16_000,
  channels: 1,
  bitrate: 24_000,
  codec: "opus",
  extension: "ogg",
  mimeType: "audio/ogg",
  container: "ogg",
  overhead: 1.03,
} as const satisfies AudioProfile;

/**
 * The copy a person LISTENS to (9 Nov 2026): what the source page's player plays, instead of the reader's original. The original
 * was capped by the storage plan (50 MB) and a long file transcribed fine and then never played. This is made in the browser at a
 * quality that is comfortable for speech and small enough that two hours always fits well under that limit. The reader keeps their
 * own file; Grasp is a study tool, not a storage locker.
 *
 * 28 kbps mono Opus at 48 kHz in WebM. Measured in a real Chrome: two hours is 25.8 MB, 49% of the 50 MB limit (the bar is under 60%).
 * 32 kbps was the first choice and measured 29.6 MB (59%, and over 60% on real speech): not "well under", for a difference nobody can
 * hear in speech. Opus is built for exactly this: 24 to 32 kbps mono is its range for clear speech.
 * WebM and not Ogg because Safari plays Opus in WebM (17.4 and up, consistently) and has not been shown to play it in Ogg; Chrome, Edge
 * and Firefox play both. A WebM written to memory has a duration and cues, so `<audio>` loads it with a real length and SEEKS (checked).
 *
 * COULD ONE FILE HAVE SERVED BOTH? Measured, two real hours in WebM: 24 kbps is 22.5 MB and fits Groq's 25 MB cap; 28 kbps is 25.8 MB
 * and does not, by 3%. The highest rate that fits is about 27 kbps, and at that margin a long, busy recording could tip it over.
 * Whether 24 or 27 kbps is comfortable is a matter of ears and is Sam's to judge: `SQUEEZE_SAMPLES_DIR=... npm run check:squeeze`
 * writes real speech at each rate to listen to. This file picks the comfortable side of that line and keeps the two-file flow, which
 * was the ruling; the simplification is a decision for him with those samples in hand.
 */
export const LISTEN = {
  sampleRate: 48_000,
  channels: 1,
  bitrate: 28_000,
  codec: "opus",
  extension: "webm",
  mimeType: "audio/webm",
  container: "webm",
  overhead: 1.10,
} as const satisfies AudioProfile;

/**
 * The storage plan's per-file limit (Supabase free plan, global). Grasp does not set it; it is what bounds a file in the bucket, and the
 * reason the listening copy exists. A test holds the listening copy's two-hour size well under it.
 */
export const STORAGE_FILE_LIMIT_BYTES = 50 * 1024 * 1024;

/** How much of the storage limit a two-hour listening copy may use. "Well under": more than 60% would not be. */
export const LISTEN_BUDGET_SHARE = 0.6;

/** The length a reader may bring: two hours (Sam's ruling, 7 Nov 2026). The only limit they meet. */
export const MAX_AUDIO_DURATION_MS = 2 * 60 * 60 * 1000;

/**
 * Groq's per-file ceiling, free tier (https://console.groq.com/docs/speech-to-text). The Edge Function carries the same number as
 * `MAX_AUDIO_BYTES`; a test fails if they drift. It is a limit on the SQUEEZED file now, never on what the reader brought.
 */
export const GROQ_MAX_BYTES = 25 * 1024 * 1024;

/** What a file of this length will weigh at a profile's bitrate: the budget that has to hold at two hours. */
export function estimateBytes(profile: Pick<AudioProfile, "bitrate" | "overhead">, durationMs: number): number {
  const seconds = Math.max(0, durationMs) / 1000;
  return Math.ceil(((profile.bitrate / 8) * seconds) * profile.overhead);
}

/** What a squeezed (transcription) file of this length will weigh. */
export const estimateSqueezedBytes = (durationMs: number): number => estimateBytes(SQUEEZE, durationMs);

/** What a listening copy of this length will weigh. */
export const estimateListeningBytes = (durationMs: number): number => estimateBytes(LISTEN, durationMs);

/** The highest bitrate at which a file of this length still fits Groq's cap, in a container with this overhead: the answer to "could one file serve both?". */
export const maxBitrateUnderGroq = (durationMs: number, overhead: number = LISTEN.overhead): number =>
  Math.floor((GROQ_MAX_BYTES / overhead) * 8 / (Math.max(1, durationMs) / 1000));

/** Does a squeezed file of this many bytes fit what Groq takes? */
export const fitsGroq = (bytes: number): boolean => bytes <= GROQ_MAX_BYTES;

/** The reader brought something longer than two hours. */
export class TooLongError extends Error {
  constructor(readonly durationMs: number) {
    super("This audio is longer than two hours.");
    this.name = "TooLongError";
  }
}

/**
 * Turn the heavy path (ffmpeg compiled to WebAssembly, `lib/squeeze-ffmpeg.ts`) on or off in one place. OFF by Sam's ruling, 9 Nov 2026
 * (see the header). The code is not deleted: a later decision to ship it is changing this to true, and the licence question for the
 * GPL-built core being settled first.
 */
export const FFMPEG_FALLBACK_ENABLED = false;

/** This BROWSER cannot open audio: it lacks WebCodecs audio encoding and the heavy path is off. The file is fine. */
export class UnsupportedBrowserError extends Error {
  constructor() {
    super("This browser cannot open audio.");
    this.name = "UnsupportedBrowserError";
  }
}

/** Neither path could read the file. */
export class UnreadableError extends Error {
  constructor(message = "The file could not be decoded.") {
    super(message);
    this.name = "UnreadableError";
  }
}

/**
 * The file opened, and it has no audio track at all: a screen recording made without a microphone, a silent clip. A subclass of
 * `UnreadableError` (nothing downstream changes), told apart because "Grasp can't read this file" would be untrue of a perfectly good
 * video that simply has nothing to listen to, and would send the reader to convert something that needs no converting.
 */
export class NoSoundError extends UnreadableError {
  constructor() {
    super("There is no audio in the file.");
    this.name = "NoSoundError";
  }
}

export type SqueezeEngine = "webcodecs" | "ffmpeg";

export type SqueezeResult = {
  /** The squeezed file, ready to upload. */
  blob: Blob;
  durationMs: number;
  engine: SqueezeEngine;
};

export type SqueezeOptions = {
  /** 0 to 1, real: the time converted over the time there is. */
  onProgress?: (fraction: number) => void;
  signal?: AbortSignal;
  /** Tests force a path (forcing "ffmpeg" bypasses the flag, so the code behind it stays testable). A reader never does. */
  engine?: SqueezeEngine;
  /** What to make. The copy a machine reads by default; `LISTEN` for the copy a person plays. */
  profile?: AudioProfile;
};

/**
 * The words a reader sees when squeezing fails, from what went wrong. The copy was ruled (7 Nov 2026); nothing is added here.
 */
export const SQUEEZE_COPY = {
  tooLong: "This audio is longer than two hours. Try a shorter one.",
  /** The same sentence for a video: its own noun (`source-noun.ts`). */
  tooLongVideo: "This video is longer than two hours. Try a shorter one.",
  // Ruled by Sam (28 Oct, ruling 9), and now it names the video formats too: a file whose sound this browser cannot decode.
  unreadable: "Grasp can't read this file. Try MP4, MOV, M4A, MP3 or WAV.",
  // Sam's wording (9 Nov 2026). It blames the browser, because the file is fine. For an old Safari it points at Safari: it cannot tell
  // a Safari that is too old from one that is new enough, and that is FLAGGED.
  unsupportedBrowser: "Grasp can't open audio in this browser. Try Chrome, Edge or Safari.",
  // MINE, flagged: a video with no audio track (a screen recording with no microphone). The ruled sentence would blame the file's format.
  noSound: "This file has no sound for Grasp to listen to.",
  progressTitle: "Getting your file ready",
  progressLine: "Squeezing it down so it uploads quickly.",
} as const;

/** The sentence for an error from `squeezeAudio`, or null when it is not one of ours (the caller then says what it knows). */
export function squeezeErrorMessage(e: unknown, noun: "audio" | "video" = "audio"): string | null {
  if (e instanceof TooLongError) return noun === "video" ? SQUEEZE_COPY.tooLongVideo : SQUEEZE_COPY.tooLong;
  if (e instanceof NoSoundError) return SQUEEZE_COPY.noSound;
  if (e instanceof UnreadableError) return SQUEEZE_COPY.unreadable;
  if (e instanceof UnsupportedBrowserError) return SQUEEZE_COPY.unsupportedBrowser;
  return null;
}

/** Can this browser encode what we send? Checked before any work is done, because Opus is the one codec a browser may lack. */
export async function canSqueezeWithWebCodecs(profile: AudioProfile = SQUEEZE): Promise<boolean> {
  if (typeof globalThis === "undefined") return false;
  const g = globalThis as unknown as { AudioEncoder?: unknown; AudioDecoder?: unknown };
  if (!g.AudioEncoder || !g.AudioDecoder) return false;
  try {
    const { canEncodeAudio } = await import("mediabunny");
    return await canEncodeAudio(profile.codec, {
      numberOfChannels: profile.channels,
      sampleRate: profile.sampleRate,
      bitrate: profile.bitrate,
    });
  } catch {
    return false;
  }
}

/**
 * Can this browser open audio at all? Asked as early as possible, when the reader chooses the audio tab and before the file picker,
 * so nobody chooses a file only to be refused. True when WebCodecs can encode Opus here, or when the heavy path is allowed.
 */
export async function canOpenAudioHere(): Promise<boolean> {
  if (FFMPEG_FALLBACK_ENABLED) return true;
  return canSqueezeWithWebCodecs(SQUEEZE);
}

/**
 * Squeezes `file` to mono 16 kHz Opus in Ogg. Streams: the file is read from the Blob in slices as it is decoded, and the encoded
 * packets are muxed as they come, so memory holds the OUTPUT (about 22 MB for two hours) and a few seconds of audio, never the file.
 *
 * Throws `TooLongError` for more than two hours, `UnreadableError` when no path can read the file, and rethrows an abort.
 */
export async function squeezeAudio(file: Blob, opts: SqueezeOptions = {}): Promise<SqueezeResult> {
  const profile = opts.profile ?? SQUEEZE;
  const wantFfmpeg = opts.engine === "ffmpeg";
  const light = !wantFfmpeg && (opts.engine === "webcodecs" || (await canSqueezeWithWebCodecs(profile)));
  if (light) {
    try {
      return await squeezeWithWebCodecs(file, opts, profile);
    } catch (e) {
      if (e instanceof TooLongError || (e instanceof DOMException && e.name === "AbortError")) throw e;
      // The light path could not read THIS file (a codec this browser cannot decode, a container it did not recognise). The heavy
      // path may, when it is allowed; it is never used for anything the light one could do.
      if (opts.engine === "webcodecs" || !FFMPEG_FALLBACK_ENABLED) throw e instanceof UnreadableError ? e : new UnreadableError(String(e));
    }
  } else if (!wantFfmpeg && !FFMPEG_FALLBACK_ENABLED) {
    // This browser cannot do the work at all and the heavy path is off: the BROWSER is what is wrong, and the reader is told so.
    throw new UnsupportedBrowserError();
  }
  const { squeezeWithFfmpeg } = await import("./squeeze-ffmpeg");
  return squeezeWithFfmpeg(file, opts, profile);
}

/** The copy a person listens to (`LISTEN`): the same pipeline, another profile. Light path only unless the flag is on. */
export const makeListeningCopy = (file: Blob, opts: Omit<SqueezeOptions, "profile"> = {}): Promise<SqueezeResult> =>
  squeezeAudio(file, { ...opts, profile: LISTEN });

/**
 * A copy Grasp makes of a reader's file holds SOUND and nothing else: no video track, whatever the input was. Checked on what was PRODUCED, not on
 * what was asked for, because a test that only proves what we did not send says nothing about what is inside what we did send (the listening copy of
 * a video held the video, re-encoded, while every test passed). This opens the finished bytes and refuses to hand them on if a picture is in them,
 * so the invariant is enforced on every upload and not only proved once. A refusal here is OUR defect, never the reader's file, so it is a plain Error.
 */
export class PictureInCopyError extends Error {
  constructor() {
    super("A copy made for upload still holds a picture.");
    this.name = "PictureInCopyError";
  }
}
async function assertAudioOnly(buffer: ArrayBuffer, profile: AudioProfile): Promise<void> {
  const { Input, BlobSource, ALL_FORMATS } = await import("mediabunny");
  const made = new Input({ source: new BlobSource(new Blob([buffer], { type: profile.mimeType })), formats: ALL_FORMATS });
  try {
    if ((await made.getPrimaryVideoTrack()) !== null) throw new PictureInCopyError();
  } finally {
    made.dispose();
  }
}

/** The light path, exported so a test can run it alone. */
export async function squeezeWithWebCodecs(file: Blob, opts: SqueezeOptions = {}, profile: AudioProfile = SQUEEZE): Promise<SqueezeResult> {
  const { Input, BlobSource, ALL_FORMATS, Output, OggOutputFormat, WebMOutputFormat, BufferTarget, Conversion, ConversionCanceledError } = await import(
    "mediabunny"
  );
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  try {
    let track;
    try {
      track = await input.getPrimaryAudioTrack();
    } catch (e) {
      throw new UnreadableError(String(e));
    }
    if (!track) throw new NoSoundError();
    if (!(await track.canDecode())) throw new UnreadableError("This browser cannot decode the file's audio.");

    // The length is checked BEFORE any work: a two-hour-and-one-minute file is refused in a moment, not after twenty minutes of squeezing.
    const seconds = (await input.getDurationFromMetadata([track])) ?? (await track.computeDuration());
    const durationMs = Math.round(seconds * 1000);
    if (durationMs > MAX_AUDIO_DURATION_MS) throw new TooLongError(durationMs);

    const output = new Output({ format: profile.container === "webm" ? new WebMOutputFormat() : new OggOutputFormat(), target: new BufferTarget() });
    const conversion = await Conversion.init({
      input,
      output,
      showWarnings: false,
      tags: {},
      // THE PICTURE IS NEVER KEPT (10 Nov 2026, Sam's ruling 1). Without this a WebM copy of a video carried the video too, re-encoded to VP9 in
      // the browser on every upload, and the player then played that picture on a later visit: the video was on the server after all. Ogg
      // (the transcription copy) cannot hold a picture, so only the listening copy ever showed it. `assertAudioOnly` below checks the result.
      video: { discard: true },
      audio: {
        codec: profile.codec,
        numberOfChannels: profile.channels,
        sampleRate: profile.sampleRate,
        bitrate: profile.bitrate,
        forceTranscode: true,
      },
    });
    if (!conversion.isValid) throw new UnreadableError("The file's audio could not be converted.");

    conversion.onProgress = (p) => opts.onProgress?.(Math.min(1, Math.max(0, p)));
    const onAbort = () => void conversion.cancel();
    opts.signal?.addEventListener("abort", onAbort);
    try {
      await conversion.execute();
    } catch (e) {
      if (e instanceof ConversionCanceledError) throw new DOMException("Squeezing was cancelled.", "AbortError");
      throw e;
    } finally {
      opts.signal?.removeEventListener("abort", onAbort);
    }

    const buffer = output.target.buffer;
    if (!buffer) throw new UnreadableError("Nothing was produced.");
    await assertAudioOnly(buffer, profile);
    opts.onProgress?.(1);
    return { blob: new Blob([buffer], { type: profile.mimeType }), durationMs, engine: "webcodecs" };
  } finally {
    input.dispose();
  }
}
