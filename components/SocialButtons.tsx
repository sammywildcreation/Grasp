/**
 * The Google button from the auth frames. Rendered because the design draws it, and disabled because no OAuth provider is configured —
 * pressing a button that cannot work is worse than one that says it cannot. **APPLE IS REMOVED (11 Nov 2026, Sam's ruling):** Apple sign-in
 * needs a paid Apple developer account, which breaks the no-spend rule while Grasp is being built. The frames still draw it. Google is built
 * properly in the next block.
 *
 * **They stack below 640px.** Side by side the pair needs about 390px, so on a
 * phone the second one clips: at 360 the page measured 387px wide and "Sign in
 * with Apple" lost its last letters. The labels are not shortened and the
 * icons do not stand in for them — the row goes vertical, each button fills
 * the width, 10px apart, 48px tall.
 */
export function SocialButtons({ google }: { google: string }) {
  const cls =
    "flex h-12 w-full items-center justify-center gap-3 rounded-12 border border-stroke-soft-200 bg-bg-weak-50 px-4 py-3 text-ui-label font-normal whitespace-nowrap text-text-strong-950 disabled:cursor-not-allowed disabled:text-text-soft-400 sm:h-10.5 sm:w-auto sm:flex-1";

  return (
    <div className="flex w-full flex-col gap-2.5 sm:flex-row sm:items-start sm:gap-4">
      <button type="button" className={cls} disabled title="Not configured yet">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/google.svg" alt="" className="size-6" />
        {google}
      </button>
    </div>
  );
}
