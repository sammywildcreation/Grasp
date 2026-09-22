/**
 * The bracket G: a white mark on an orange rounded tile. Exported whole from
 * the Figma frame — the tile, its gradient and the glyph are all inside the one
 * SVG. The old bolt mark is retired.
 *
 * The artwork's viewBox is 42.667 on a 40px tile, which is why the image is
 * sized slightly larger than its box and clipped, exactly as the frame does it.
 */
export function Logo({ className = "size-10" }: { className?: string }) {
  return (
    <span className={`${className} block shrink-0 overflow-hidden rounded-logo`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/brand/logo-group.svg"
        alt="Grasp"
        className="size-[106.667%] max-w-none"
      />
    </span>
  );
}
