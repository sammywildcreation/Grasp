/**
 * What the microphone is hearing, in numbers (Record, 11 Nov 2026).
 *
 * Pure: the component feeds it the level it measured and acts on what it says, so the rule that decides "we can hear you" and "we are barely picking
 * anything up" is tested with sequences of levels and not only seen. Levels are dBFS (0 is the loudest a digital signal can be; speech into a laptop mic
 * lands around -35 to -20 on its loudest syllables, a quiet room around -60 and below).
 *
 * WHAT "BARELY HEARING YOU" MEANS, AND ITS LIMIT. The input is low (see also FLAT below) when the LOUDEST thing heard in the last `LOW_WINDOW_MS` is still under `LOW_PEAK_DB`.
 * It looks at the peak and not the average because speech is mostly pauses: an average over a lecturer who is talking would sit low, and the warning
 * would fire at a good level. The limit is the other way: a speaker who is silent for the whole window (a long pause, an empty room before the talk
 * starts) is indistinguishable from a mic that is too quiet, and gets the warning too. It never stops or blocks the recording, and it clears the
 * moment something loud enough is heard, so the cost of that is one line of text for a few seconds. NONE of these numbers is tuned against many
 * microphones: they are measured against real speech at three gains (`npm run check:recording`) and stand until a real person's recording says
 * otherwise.
 */

/** dBFS of the RMS of a block of samples in -1..1. Silence is `FLOOR_DB`, never -Infinity, so it can be compared and drawn. */
export const FLOOR_DB = -100;

export function rmsDb(samples: ArrayLike<number>): number {
  const n = samples.length;
  if (n === 0) return FLOOR_DB;
  let sum = 0;
  for (let i = 0; i < n; i++) sum += samples[i] * samples[i];
  const rms = Math.sqrt(sum / n);
  return rms <= 0 ? FLOOR_DB : Math.max(FLOOR_DB, 20 * Math.log10(rms));
}

/** The quietest and loudest levels the meter draws between. Below the first the bars rest at their shortest. */
export const METER_MIN_DB = -60;
export const METER_MAX_DB = -12;

/** 0 to 1 for the bars. Linear in dB between the two ends, because that is how loudness is heard. */
export function levelToUnit(db: number): number {
  if (!Number.isFinite(db)) return 0;
  return Math.min(1, Math.max(0, (db - METER_MIN_DB) / (METER_MAX_DB - METER_MIN_DB)));
}

/** "We can hear you": something at least this loud was heard in the last `HEAR_WINDOW_MS`. */
export const HEAR_DB = -45;
export const HEAR_WINDOW_MS = 2000;

/** The recording is "barely hearing you": nothing louder than this in the last `LOW_WINDOW_MS` (and not in the first seconds, `LOW_GRACE_MS`). */
export const LOW_PEAK_DB = -48;
export const LOW_WINDOW_MS = 6000;
export const LOW_GRACE_MS = 3000;

/**
 * THE SECOND WAY TO BE LOW: FLAT (11 Nov 2026, after Sam covered his microphone with his hand and nothing warned).
 * The browser's automatic gain winds a quiet signal back up, so a covered mic's noise is lifted to an ordinary-looking level and "how loud" says nothing is
 * wrong. What the gain cannot lift into existence is VARIATION: speech rises and falls by tens of dB from syllable to pause, a covered or empty mic is a
 * steady hiss. MEASURED through Chrome with noise suppression, echo cancellation and gain all on (`scripts/measure-low-input.mjs`, 100 ms levels over 43 s,
 * spread = 90th minus 10th percentile): covered mic nobody talking 3.7 dB, empty room 3.2; speech across a room 11.7, speech through a hand 26.7, a very quiet
 * close speaker 44.0, speech in a loud room 40.9, normal 68.6. So the line sits at 8: more than twice the flat cases and 3.7 under the lowest speech.
 * KNOWN LIMITS, not hidden: speech through a hand with gain on is NOT flat (26.7) and is left to the peak rule; a speaker silent for the whole window looks
 * flat and is warned (a line of text that clears when they speak); a steady loud noise with nobody speaking is warned too, which is true: nothing is being said.
 */
export const FLAT_SPREAD_DB = 8;

export type LevelReading = { db: number; at: number };

/**
 * THE WARNING LATCHES. Once raised it stays until the input has been heard properly (`HEAR_DB` within `HEAR_WINDOW_MS`) and not merely until one
 * loud sample falls in the window: the browser's automatic gain takes several seconds to lift a quiet microphone (measured: a signal 60 dB down is
 * quiet for about ten seconds and then boosted to audible), and a warning that flashes for two seconds and goes is worse than none.
 */
export type LevelTracker = {
  /** Feed one measurement. `at` is a clock in ms that only counts while recording (a pause does not advance it). */
  push(at: number, db: number): void;
  /** Heard something at least `HEAR_DB` loud within `HEAR_WINDOW_MS`. For the mic check, and for "we can hear you clearly". */
  heard(at: number): boolean;
  /** Barely hearing anything: see the file's header. False until a full window of recording has passed. */
  low(at: number): boolean;
  /** Forget everything (a new recording, or the mic check starting over). */
  reset(): void;
};

export function createLevelTracker(): LevelTracker {
  let readings: LevelReading[] = [];
  let first: number | null = null;
  let latched = false;
  const peak = (from: number, to: number): number => {
    let p = FLOOR_DB;
    for (const r of readings) if (r.at >= from && r.at <= to && r.db > p) p = r.db;
    return p;
  };
  const spread = (from: number, to: number): number => {
    const v = readings.filter((r) => r.at >= from && r.at <= to).map((r) => r.db).sort((a, b) => a - b);
    if (v.length < 10) return Infinity; // too few readings to call anything flat
    return v[Math.floor(v.length * 0.9)] - v[Math.floor(v.length * 0.1)];
  };
  return {
    push(at, db) {
      if (first === null) first = at;
      readings.push({ db, at });
      // Nothing older than the longest window is ever read again.
      const keep = at - Math.max(LOW_WINDOW_MS, HEAR_WINDOW_MS) - 1000;
      if (readings.length > 4000 || (readings[0] && readings[0].at < keep)) readings = readings.filter((r) => r.at >= keep);
    },
    heard(at) {
      return peak(at - HEAR_WINDOW_MS, at) >= HEAR_DB;
    },
    low(at) {
      if (first === null) return false;
      // Not before a whole window of recording has passed AND the grace at the start is over: a recording that has just begun has not had time to be loud.
      if (at - first < Math.max(LOW_WINDOW_MS, LOW_GRACE_MS)) return false;
      if (peak(at - LOW_WINDOW_MS, at) < LOW_PEAK_DB || spread(at - LOW_WINDOW_MS, at) < FLAT_SPREAD_DB) latched = true;
      else if (latched && peak(at - HEAR_WINDOW_MS, at) >= HEAR_DB) latched = false;
      return latched;
    },
    reset() {
      readings = [];
      first = null;
      latched = false;
    },
  };
}
