import { ApplyRememberedTheme } from "@/components/ApplyRememberedTheme";
import { NotFoundContent } from "@/components/NotFoundContent";

/**
 * A `notFound()` thrown inside the app (21 Nov 2026): today that is a source id that does not exist or was deleted
 * (`app/(app)/sources/[id]/page.tsx`). It lives in the `(app)` group, so it renders INSIDE the app layout: the sidebar, the mobile
 * top bar and the drawer stay, and only the page area says the page is missing. Someone looking for a source that is gone is told
 * something is missing, not thrown out of Grasp.
 *
 * The content is shared with the root 404 (`NotFoundContent`); this is only the frame: the page panel every screen sits in (the same
 * as `error.tsx`'s), centred.
 *
 * **It applies the remembered theme itself** (`ApplyRememberedTheme`). Measured: a `notFound()` thrown by a page is served as Next's
 * client-rendered error shell (`<html id="__next_error__">`, also for the root 404 it replaced here), where the layout's inline theme
 * script never runs, so in dark mode the sidebar and this page came out light. The root 404 for a URL that matches no route is a normal
 * streamed render and is themed correctly; it is untouched.
 */
export default function AppNotFound() {
  return (
    <>
      <ApplyRememberedTheme />
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center overflow-hidden rounded-18 bg-bg-white-0 px-4 py-16">
        <NotFoundContent />
      </div>
    </>
  );
}
