/**
 * Google and Apple buttons from the auth frames. They are rendered because the
 * design draws them, and disabled because no OAuth provider is configured —
 * pressing a button that cannot work is worse than one that says it cannot.
 */
export function SocialButtons({
  google,
  apple,
}: {
  google: string;
  apple: string;
}) {
  const cls =
    "flex h-10.5 flex-1 items-center justify-center gap-3 rounded-12 border border-stroke-soft-200 bg-bg-weak-50 px-4 py-3 text-ui-label font-normal whitespace-nowrap text-text-strong-950 disabled:cursor-not-allowed disabled:text-text-soft-400";

  return (
    <div className="flex w-full items-start gap-4">
      <button type="button" className={cls} disabled title="Not configured yet">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/google.svg" alt="" className="size-6" />
        {google}
      </button>
      <button type="button" className={cls} disabled title="Not configured yet">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/apple.svg" alt="" className="size-6" />
        {apple}
      </button>
    </div>
  );
}
