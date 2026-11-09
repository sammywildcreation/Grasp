/**
 * The HEAVY path: ffmpeg compiled to WebAssembly, for the browsers the light path cannot serve (audio slice two, 7 Nov 2026).
 *
 * WHAT IT COSTS, measured: `ffmpeg-core.wasm` is 32.2 MB raw, 10.2 MB gzip and 9.3 MB brotli (jsDelivr serves brotli), plus a 112 KB
 * loader. That lands on the FIRST audio upload of whoever needs it, on their mobile data, so it is used only when the light path
 * (`lib/squeeze.ts`: WebCodecs through Mediabunny, ~0.15 MB) cannot decode the file or this browser cannot encode Opus: Firefox on Android,
 * Safari before 26, an unusual codec. Single-threaded (the core is built without threads), so a long file is slow: measured speed is in
 * CLAUDE.md. The core is built with `--enable-gpl` (x264 and friends, none of which are used here): see the licence note there.
 *
 * HOW. The core and its wasm are fetched from a PINNED version on jsDelivr with their SHA-256 checked, turned into blob URLs and run in
 * a Worker made from an inline script (no bundler worker, so nothing here depends on how the app is built). The input is mounted into the
 * worker's file system with WORKERFS, which reads the Blob lazily instead of copying it, so a 200 MB file does not become 200 MB of
 * wasm memory. ffmpeg decodes, downmixes to mono, resamples to 16 kHz and encodes Opus into Ogg; only the OUTPUT (about 22 MB for two
 * hours) is held in memory. Progress is read from ffmpeg's own log (its Duration line, then each `time=`), so the percentage is real.
 */
import { MAX_AUDIO_DURATION_MS, SQUEEZE, TooLongError, UnreadableError, type AudioProfile, type SqueezeOptions, type SqueezeResult } from "./squeeze";

/* The switch for this path is `FFMPEG_FALLBACK_ENABLED` in `lib/squeeze.ts`, next to the gate that reads it: OFF (9 Nov 2026). Nothing here checks it, so a test can force this path and the code stays proved while it is off. */

/** Pinned, with the digests of the exact bytes this code was written and tested against. A CDN that serves anything else is refused. */
export const FFMPEG_CORE = {
  version: "0.12.10",
  js: {
    url: "https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.10/dist/umd/ffmpeg-core.js",
    sha256: "b266ab5b952555881dd6310663986994a182acb2b7ff25cf10a25f7a37ac2b21",
    approxBytes: 112_059,
  },
  wasm: {
    url: "https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.10/dist/umd/ffmpeg-core.wasm",
    sha256: "9f57947a5bd530d8f00c5b3f2cb2a3492faa7e5d823315342d6a8656d0a6b7b7",
    // Uncompressed: the browser reports progress against the compressed size, which fetch does not expose, so this is the honest denominator
    // for bytes read after decompression.
    approxBytes: 32_232_419,
  },
} as const;

/** How much of the percentage the one-time download is allowed to be (the rest is the squeezing). The download is the slow, unknown part. */
export const DOWNLOAD_SHARE = 0.25;

/** ffmpeg's arguments for a profile: mono Opus at its sample rate and bitrate, in its container. The same output as the light path. */
export function ffmpegArgs(input: string, output: string, profile: AudioProfile = SQUEEZE): string[] {
  return [
    "-i", input,
    "-vn",
    "-ac", String(profile.channels),
    "-ar", String(profile.sampleRate),
    "-c:a", "libopus",
    "-b:a", String(profile.bitrate),
    "-application", "voip",
    "-f", profile.container,
    "-y", output,
  ];
}

/** "00:37:12.34" to milliseconds, or null. */
export function parseClock(text: string): number | null {
  const m = text.match(/(\d+):(\d{2}):(\d{2})(?:\.(\d+))?/);
  if (!m) return null;
  const frac = m[4] ? Number(`0.${m[4]}`) : 0;
  return Math.round((Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) + frac) * 1000);
}

/** What one ffmpeg log line says: the length of the input, how far along the output is, or nothing. */
export function readLogLine(line: string): { duration: number } | { time: number } | null {
  const d = line.match(/^\s*Duration:\s*([\d:.]+)/);
  if (d) {
    const ms = parseClock(d[1]);
    return ms === null ? null : { duration: ms };
  }
  const t = line.match(/(?:^|\s)time=\s*([\d:.]+)/);
  if (t) {
    const ms = parseClock(t[1]);
    return ms === null ? null : { time: ms };
  }
  return null;
}

async function sha256Hex(bytes: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Fetches a pinned file, reporting bytes as they arrive, and refuses it if its digest is not the pinned one. */
async function fetchPinned(asset: { url: string; sha256: string; approxBytes: number }, onBytes: (n: number) => void, type: string): Promise<string> {
  const res = await fetch(asset.url);
  if (!res.ok || !res.body) throw new Error(`The audio tools could not be loaded (${res.status}).`);
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    total += value.byteLength;
    onBytes(total);
  }
  const whole = new Uint8Array(total);
  let at = 0;
  for (const c of chunks) {
    whole.set(c, at);
    at += c.byteLength;
  }
  if ((await sha256Hex(whole.buffer)) !== asset.sha256) throw new Error("The audio tools did not match what was expected, so they were not run.");
  return URL.createObjectURL(new Blob([whole], { type }));
}

/** The worker, as text: loads the core, mounts the input, runs ffmpeg, answers with the output. Plain JS: it is never bundled. */
const WORKER_SOURCE = `
let core;
self.onmessage = async (e) => {
  const m = e.data;
  try {
    importScripts(m.coreURL);
    core = await self.createFFmpegCore({
      mainScriptUrlOrBlob: m.coreURL + '#' + btoa(JSON.stringify({ wasmURL: m.wasmURL, workerURL: '' })),
    });
    core.setLogger((l) => self.postMessage({ type: 'log', message: l.message }));
    core.FS.mkdir('/in');
    core.FS.mount(core.FS.filesystems.WORKERFS, { blobs: [{ name: 'input', data: m.file }] }, '/in');
    core.setTimeout(-1);
    core.exec(...m.args);
    const ret = core.ret;
    core.reset();
    if (ret !== 0) { self.postMessage({ type: 'failed', ret }); return; }
    const out = core.FS.readFile(m.outName);
    self.postMessage({ type: 'done', data: out.buffer }, [out.buffer]);
  } catch (err) {
    self.postMessage({ type: 'error', message: String((err && err.message) || err) });
  }
};
`;

export async function squeezeWithFfmpeg(file: Blob, opts: SqueezeOptions, profile: AudioProfile = SQUEEZE): Promise<SqueezeResult> {
  const report = (fraction: number) => opts.onProgress?.(Math.min(1, Math.max(0, fraction)));
  report(0);

  // 1. The one-time download, as a real percentage of the first part of the bar.
  const total = FFMPEG_CORE.js.approxBytes + FFMPEG_CORE.wasm.approxBytes;
  let jsBytes = 0;
  let wasmBytes = 0;
  const downloaded = () => report(((jsBytes + wasmBytes) / total) * DOWNLOAD_SHARE);
  let coreURL: string;
  let wasmURL: string;
  try {
    [coreURL, wasmURL] = await Promise.all([
      fetchPinned(FFMPEG_CORE.js, (n) => { jsBytes = n; downloaded(); }, "text/javascript"),
      fetchPinned(FFMPEG_CORE.wasm, (n) => { wasmBytes = n; downloaded(); }, "application/wasm"),
    ]);
  } catch (e) {
    // The tools could not be had (offline, blocked, tampered with). There is no ruled sentence for that; the reader is told the file
    // cannot be read, which is true of what this browser can do for them, and the cause is in the console.
    console.error(`squeeze: ${e instanceof Error ? e.message : String(e)}`);
    throw new UnreadableError(String(e));
  }
  report(DOWNLOAD_SHARE);
  opts.signal?.throwIfAborted();

  // 2. The work, in a worker.
  const worker = new Worker(URL.createObjectURL(new Blob([WORKER_SOURCE], { type: "text/javascript" })));
  try {
    return await new Promise<SqueezeResult>((resolve, reject) => {
      let durationMs = 0;
      let tail = "";
      const onAbort = () => {
        worker.terminate();
        reject(new DOMException("Squeezing was cancelled.", "AbortError"));
      };
      opts.signal?.addEventListener("abort", onAbort, { once: true });
      worker.onmessage = (ev: MessageEvent) => {
        const m = ev.data as { type: string; message?: string; data?: ArrayBuffer };
        if (m.type === "log" && m.message) {
          tail = `${tail}\n${m.message}`.slice(-2000);
          const line = readLogLine(m.message);
          if (line && "duration" in line) {
            durationMs = line.duration;
            // Refused the moment its length is known, before the work: the worker is stopped, not left to squeeze two and a half hours.
            if (durationMs > MAX_AUDIO_DURATION_MS) {
              worker.terminate();
              reject(new TooLongError(durationMs));
            }
          } else if (line && "time" in line && durationMs > 0) {
            report(DOWNLOAD_SHARE + (line.time / durationMs) * (1 - DOWNLOAD_SHARE));
          }
        } else if (m.type === "done" && m.data) {
          report(1);
          resolve({ blob: new Blob([m.data], { type: profile.mimeType }), durationMs, engine: "ffmpeg" });
        } else if (m.type === "failed" || m.type === "error") {
          reject(new UnreadableError(m.message ?? tail));
        }
      };
      worker.onerror = (ev) => reject(new UnreadableError(ev.message));
      const outName = `/out.${profile.extension}`;
      worker.postMessage({ coreURL, wasmURL, file, outName, args: ffmpegArgs("/in/input", outName, profile) });
    });
  } finally {
    worker.terminate();
    URL.revokeObjectURL(coreURL);
    URL.revokeObjectURL(wasmURL);
  }
}
