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
 * WHAT IS PRODUCED: mono, 16 kHz (what Groq transcribes at), Opus at 24 kbps, in an OGG container. Groq lists ogg and webm among its
 * accepted types and does not list bare Opus, so Opus sits in Ogg. 24 kbps of speech is three kilobytes a second: two hours is about
 * 22 MB, under the 25 MB cap. That is a budget this file checks (`fitsGroq`), never assumes.
 */

/** What the squeezed file is. One place; the Edge Function reads the extension from the stored path. */
export const SQUEEZE = {
  sampleRate: 16_000,
  channels: 1,
  bitrate: 24_000,
  codec: "opus",
  extension: "ogg",
  mimeType: "audio/ogg",
} as const;

/** The length a reader may bring: two hours (Sam's ruling, 7 Nov 2026). The only limit they meet. */
export const MAX_AUDIO_DURATION_MS = 2 * 60 * 60 * 1000;

/**
 * Groq's per-file ceiling, free tier (https://console.groq.com/docs/speech-to-text). The Edge Function carries the same number as
 * `MAX_AUDIO_BYTES`; a test fails if they drift. It is a limit on the SQUEEZED file now, never on what the reader brought.
 */
export const GROQ_MAX_BYTES = 25 * 1024 * 1024;

/**
 * Ogg's framing costs a little on top of the audio: a page header per packet batch. Measured, not guessed: a real two-hour encode
 * through this module (`npm run check:squeeze`) is within this allowance. Used only for the estimate.
 */
const CONTAINER_OVERHEAD = 1.03;

/** What a squeezed file of this length will weigh, from the bitrate: the budget that has to hold at two hours. */
export function estimateSqueezedBytes(durationMs: number): number {
  const seconds = Math.max(0, durationMs) / 1000;
  return Math.ceil(((SQUEEZE.bitrate / 8) * seconds) * CONTAINER_OVERHEAD);
}

/** Does a squeezed file of this many bytes fit what Groq takes? */
export const fitsGroq = (bytes: number): boolean => bytes <= GROQ_MAX_BYTES;

/** The reader brought something longer than two hours. */
export class TooLongError extends Error {
  constructor(readonly durationMs: number) {
    super("This audio is longer than two hours.");
    this.name = "TooLongError";
  }
}

/** Neither path could read the file. */
export class UnreadableError extends Error {
  constructor(message = "The file could not be decoded.") {
    super(message);
    this.name = "UnreadableError";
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
  /** Tests force a path. A reader never does. */
  engine?: SqueezeEngine;
};

/**
 * The words a reader sees when squeezing fails, from what went wrong. The copy was ruled (7 Nov 2026); nothing is added here.
 */
export const SQUEEZE_COPY = {
  tooLong: "This audio is longer than two hours. Try a shorter one.",
  unreadable: "Grasp can't read this file. Try MP3, M4A or WAV.",
  progressTitle: "Getting your file ready",
  progressLine: "Squeezing it down so it uploads quickly.",
} as const;

/** The sentence for an error from `squeezeAudio`, or null when it is not one of ours (the caller then says what it knows). */
export function squeezeErrorMessage(e: unknown): string | null {
  if (e instanceof TooLongError) return SQUEEZE_COPY.tooLong;
  if (e instanceof UnreadableError) return SQUEEZE_COPY.unreadable;
  return null;
}

/** Can this browser encode what we send? Checked before any work is done, because Opus is the one codec a browser may lack. */
export async function canSqueezeWithWebCodecs(): Promise<boolean> {
  if (typeof globalThis === "undefined") return false;
  const g = globalThis as unknown as { AudioEncoder?: unknown; AudioDecoder?: unknown; isSecureContext?: boolean };
  if (!g.AudioEncoder || !g.AudioDecoder) return false;
  try {
    const { canEncodeAudio } = await import("mediabunny");
    return await canEncodeAudio(SQUEEZE.codec, {
      numberOfChannels: SQUEEZE.channels,
      sampleRate: SQUEEZE.sampleRate,
      bitrate: SQUEEZE.bitrate,
    });
  } catch {
    return false;
  }
}

/**
 * Squeezes `file` to mono 16 kHz Opus in Ogg. Streams: the file is read from the Blob in slices as it is decoded, and the encoded
 * packets are muxed as they come, so memory holds the OUTPUT (about 22 MB for two hours) and a few seconds of audio, never the file.
 *
 * Throws `TooLongError` for more than two hours, `UnreadableError` when no path can read the file, and rethrows an abort.
 */
export async function squeezeAudio(file: Blob, opts: SqueezeOptions = {}): Promise<SqueezeResult> {
  const wantFfmpeg = opts.engine === "ffmpeg";
  if (!wantFfmpeg && (opts.engine === "webcodecs" || (await canSqueezeWithWebCodecs()))) {
    try {
      return await squeezeWithWebCodecs(file, opts);
    } catch (e) {
      if (e instanceof TooLongError || (e instanceof DOMException && e.name === "AbortError")) throw e;
      // The light path could not read THIS file (a codec this browser cannot decode, a container it did not recognise). The heavy
      // path may; it is never used for anything the light one could do.
      if (opts.engine === "webcodecs") throw e instanceof UnreadableError ? e : new UnreadableError(String(e));
    }
  }
  const { squeezeWithFfmpeg } = await import("./squeeze-ffmpeg");
  return squeezeWithFfmpeg(file, opts);
}

/** The light path, exported so a test can run it alone. */
export async function squeezeWithWebCodecs(file: Blob, opts: SqueezeOptions = {}): Promise<SqueezeResult> {
  const { Input, BlobSource, ALL_FORMATS, Output, OggOutputFormat, BufferTarget, Conversion, ConversionCanceledError } = await import(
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
    if (!track) throw new UnreadableError("There is no audio in the file.");
    if (!(await track.canDecode())) throw new UnreadableError("This browser cannot decode the file's audio.");

    // The length is checked BEFORE any work: a two-hour-and-one-minute file is refused in a moment, not after twenty minutes of squeezing.
    const seconds = (await input.getDurationFromMetadata([track])) ?? (await track.computeDuration());
    const durationMs = Math.round(seconds * 1000);
    if (durationMs > MAX_AUDIO_DURATION_MS) throw new TooLongError(durationMs);

    const output = new Output({ format: new OggOutputFormat(), target: new BufferTarget() });
    const conversion = await Conversion.init({
      input,
      output,
      showWarnings: false,
      tags: {},
      audio: {
        codec: SQUEEZE.codec,
        numberOfChannels: SQUEEZE.channels,
        sampleRate: SQUEEZE.sampleRate,
        bitrate: SQUEEZE.bitrate,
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
    opts.onProgress?.(1);
    return { blob: new Blob([buffer], { type: SQUEEZE.mimeType }), durationMs, engine: "webcodecs" };
  } finally {
    input.dispose();
  }
}
