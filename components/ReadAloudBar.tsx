"use client";

import { useSyncExternalStore } from "react";
import { Icon } from "./Icon";
import { ToolbarDivider } from "./ReaderToolbar";
import { READ_FOLLOW_EVENT } from "@/lib/reading";
import { SPEECH_RATES } from "@/lib/speech";
import { serverSpeechState, webSpeaker } from "@/lib/speech-web";

/**
 * The read-aloud bar, from "document - Read aloud & voice Volume" (409:5567).
 *
 * **It replaces the left pill while speaking** — same slot, same shadow and
 * radius. Index, zoom, Read Aloud and search all go; the right pill is
 * untouched. Reading is a mode, and the bar is what the mode looks like.
 *
 * Measured off the frame: 40 tall, radius 12, padding 8 all round, row gap 14.
 * Pause is the icon plus 8 and a 22px divider. The scrubber is 167x12. The
 * speed control is three labels with two hairline separators, not a segmented
 * control.
 *
 * **Width is 420, not the frame's 385.** `cancel-01` is drawn at x=380 inside
 * a 369-wide row in a 385-wide pill, so it overflowed its own container by
 * 27px — a drawing slip, confirmed by measurement rather than assumed. Hugging
 * the contents at the frame's own gaps gives exactly 420.
 *
 * **Inactive speed labels are `text/sub-600`, not the drawn `text/soft-400`.**
 * Soft-400 at 14px measures 2.63:1 on this ground in light and 3.94:1 in dark,
 * both under AA. Sub-600 is 7.13:1 and 6.74:1.
 */
export function ReadAloudBar() {
  const state = useSyncExternalStore(
    webSpeaker.subscribe,
    webSpeaker.getState,
    serverSpeechState,
  );

  const playing = state.status === "speaking";
  const percent = Math.round(state.progress * 100);

  return (
    <div className="pointer-events-auto flex h-10 items-center rounded-12 border border-stroke-soft-200 bg-bg-white-0 p-2 drop-shadow-[0_0_15px_rgba(0,0,0,0.16)]">
      <div className="flex items-center gap-3.5">
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            aria-label={playing ? "Pause" : "Resume"}
            onClick={() => (playing ? webSpeaker.pause() : webSpeaker.resume())}
            className="flex size-6 items-center justify-center text-text-sub-600 transition-colors hover:text-text-strong-950"
          >
            <Icon name={playing ? "pause" : "play"} className="size-6" />
          </button>
          <ToolbarDivider />
        </div>

        {/* A real range input: drag, keyboard and the arrow keys come from the
            platform, and a scrubber that cannot be operated from a keyboard is
            a decoration. The played portion is a gradient rather than a second
            element, so there is one thing to keep in sync. */}
        <input
          type="range"
          min={0}
          max={100}
          step={1}
          value={percent}
          aria-label="Reading position"
          aria-valuetext={`${percent} per cent`}
          onChange={(e) => {
            // Dragging the scrubber is asking to be taken somewhere, so follow
            // mode comes back on even if the reader had scrolled away.
            window.dispatchEvent(new CustomEvent(READ_FOLLOW_EVENT));
            webSpeaker.seek(Number(e.target.value) / 100);
          }}
          style={{
            // The frame gives the scrubber a 167x12 box with a 4px track in
            // it. Painting the track as a centred background keeps the full
            // 12px as the grab area — a 4px-tall target is a thing you miss.
            backgroundImage: `linear-gradient(to right, var(--orange-500) ${percent}%, var(--bg-soft-200) ${percent}%)`,
            backgroundSize: "100% 4px",
            backgroundPosition: "center",
            backgroundRepeat: "no-repeat",
          }}
          className="h-3 w-[167px] shrink-0 cursor-pointer appearance-none bg-transparent outline-none [&::-moz-range-thumb]:size-3 [&::-moz-range-thumb]:cursor-pointer [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-0 [&::-moz-range-thumb]:bg-orange-500 [&::-webkit-slider-thumb]:size-3 [&::-webkit-slider-thumb]:cursor-pointer [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-orange-500"
        />

        {/* Volume is a toggle to muted and back rather than a second slider:
            the frame draws one icon, and the OS already owns the fine control.
            Nothing here is drawn for a muted state, so it is the icon dimmed. */}
        <button
          type="button"
          aria-label={state.volume === 0 ? "Unmute" : "Mute"}
          aria-pressed={state.volume === 0}
          onClick={() => webSpeaker.setVolume(state.volume === 0 ? 1 : 0)}
          className={`flex size-6 shrink-0 items-center justify-center transition-colors ${
            state.volume === 0
              ? "text-text-soft-400"
              : "text-text-sub-600 hover:text-text-strong-950"
          }`}
        >
          <Icon name="volume-high" className="size-6" />
        </button>

        {/* The group is no longer pinned to the frame's 101px. Each speed was
            a bare label: 1x measured 13x20, the smallest target on screen, and
            all three together came to less than two icon buttons. That is why
            coming back down to 1x took several clicks while going up to the
            25px-wide 1.5x did not. Minimum 32x24 each, and the pill grows. */}
        <div
          role="group"
          aria-label="Speed"
          className="flex shrink-0 items-center justify-center gap-1"
        >
          {SPEECH_RATES.map((rate, i) => (
            <span key={rate} className="flex items-center gap-1">
              {i > 0 ? (
                // Decoration between the options, not content — a screen
                // reader announcing "vertical line" twice helps nobody.
                <span aria-hidden="true" className="text-onest-light-xs-1 text-text-soft-400">
                  |
                </span>
              ) : null}
              <button
                type="button"
                aria-pressed={state.rate === rate}
                onClick={() => webSpeaker.setRate(rate)}
                // The active state moves on click even though the rate itself
                // takes effect on the next chunk — a button that looks dead
                // for a second reads as broken.
                className={`flex h-6 min-w-8 items-center justify-center rounded-6 px-2 text-ui-label transition-colors ${
                  state.rate === rate
                    ? "font-semibold text-text-strong-950"
                    : "text-text-sub-600 hover:bg-hover-weak hover:text-text-strong-950"
                }`}
              >
                {rate}x
              </button>
            </span>
          ))}
        </div>

        <button
          type="button"
          aria-label="Stop reading"
          onClick={() => webSpeaker.cancel()}
          className="flex size-6 shrink-0 items-center justify-center text-text-sub-600 transition-colors hover:text-text-strong-950"
        >
          <Icon name="cancel-01" className="size-6" />
        </button>
      </div>
    </div>
  );
}
