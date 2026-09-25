import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /*
   * Defaults to .next. Set NEXT_DIST_DIR to build somewhere else, which is
   * what lets a production build run alongside a dev server instead of both
   * writing into the same directory — the case being previewing on a phone
   * through a tunnel while `next dev` stays up.
   */
  distDir: process.env.NEXT_DIST_DIR || ".next",
};

export default nextConfig;
