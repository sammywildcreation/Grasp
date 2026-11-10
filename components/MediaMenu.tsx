"use client";

import { useEffect, useRef, useState } from "react";
import { Icon, type IconName } from "./Icon";

/**
 * The menu behind the vertical dots in the player bar (AUDIO-VIDEO-UI.md section 2.5; Sam's frame `Audio Edit`, node 5598:17582).
 * Exactly two items, both ruled to stay (27 Oct): Select Part, and Delete in red with the trash. Delete here is the same delete as the
 * Library's, behind the same confirm: this only asks for it, it does not do it (`MediaReaderLive` holds the dialog and the action).
 *
 * Drawn: a white card, radius 16 on the frame (14 here, the scale's value for a floating card), 8px inside, 4px between items, a soft
 * shadow; each item 8px in, radius 8, a 20px icon and 14/20 text. The frame shows the first item on `bg/soft-200`; that is its
 * highlighted state, and here it is the hover and the focus.
 *
 * It opens OVER the player, anchored to the dots. Escape and a press outside close it, because a menu that only closes by choosing is
 * a menu that gets chosen from by accident (and one of its two items destroys things). Arrow keys move between the items; focus goes to
 * the first on open and back to the dots on Escape.
 */
export function MediaMenu({
  onSelectPart,
  onDelete,
  selectPartDisabled = false,
  onPicture = false,
  onOpenChange,
}: {
  onSelectPart?: () => void;
  onDelete?: () => void;
  selectPartDisabled?: boolean;
  /** The dots sit ON a video's picture (10 Nov 2026): white ink in both themes (`art/ink`) on the scrim, where the bar's own ink would be dark on a dark scrim in light. */
  onPicture?: boolean;
  /** Told when the menu opens and closes, so a video's controls stay up under an open menu instead of fading out from under it. */
  onOpenChange?: (open: boolean) => void;
}) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    onOpenChange?.(open);
  }, [open, onOpenChange]);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);

  const items: { key: string; label: string; icon: IconName; danger?: boolean; disabled?: boolean; run: () => void }[] = [];
  if (onSelectPart) items.push({ key: "select", label: "Select Part", icon: "scissor", disabled: selectPartDisabled, run: onSelectPart });
  if (onDelete) items.push({ key: "delete", label: "Delete", icon: "delete-02", danger: true, run: onDelete });

  useEffect(() => {
    if (!open) return;
    menu.current?.querySelector<HTMLElement>("[role='menuitem']:not([disabled])")?.focus({ preventScroll: true });
    const onPointerDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        trigger.current?.focus({ preventScroll: true });
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (items.length === 0) return null;

  const move = (e: React.KeyboardEvent, delta: number) => {
    e.preventDefault();
    const all = [...(menu.current?.querySelectorAll<HTMLElement>("[role='menuitem']:not([disabled])") ?? [])];
    const at = all.indexOf(document.activeElement as HTMLElement);
    all[(at + delta + all.length) % all.length]?.focus({ preventScroll: true });
  };

  return (
    <div ref={root} className="relative">
      <button
        ref={trigger}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="More options"
        onClick={() => setOpen((o) => !o)}
        className={`flex size-11 items-center justify-center rounded-12 sm:size-10 ${
          onPicture ? "text-art-ink hover:bg-bg-overlay" : "text-text-strong-950 hover:bg-hover-weak"
        }`}
      >
        <Icon name="more-vertical" className="size-5" />
      </button>
      {open ? (
        <div
          ref={menu}
          role="menu"
          aria-label="More options"
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") move(e, 1);
            else if (e.key === "ArrowUp") move(e, -1);
          }}
          className="absolute top-full right-0 z-30 mt-1 flex w-44 flex-col gap-1 rounded-14 border border-stroke-soft-200 bg-bg-white-0 p-2 shadow-[0_16px_32px_-12px_rgba(0,0,0,0.1)]"
        >
          {items.map((item) => (
            <button
              key={item.key}
              type="button"
              role="menuitem"
              disabled={item.disabled}
              onClick={() => {
                setOpen(false);
                item.run();
              }}
              className={`flex w-full items-center gap-2 rounded-8 p-2 text-left text-onest-regular-xs transition-colors hover:bg-bg-soft-200 focus-visible:bg-bg-soft-200 disabled:cursor-not-allowed disabled:text-text-soft-400 disabled:hover:bg-transparent ${
                item.danger ? "text-state-error-text" : "text-text-strong-950"
              }`}
            >
              <Icon name={item.icon} className="size-5 shrink-0" />
              {item.label}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
