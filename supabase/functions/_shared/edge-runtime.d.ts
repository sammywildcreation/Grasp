/**
 * The one piece of the Supabase Edge Runtime these functions use.
 *
 * Supabase publishes full types as jsr:@supabase/functions-js, but Deno 2.9
 * refuses packages published after its minimum-dependency-date floor, and the
 * current release is newer than that. Declaring the single global used here is
 * smaller than pinning a dependency to work around a supply-chain guard.
 *
 * waitUntil keeps a promise alive after the response is returned, which is how
 * a function can answer 202 and go on working.
 */
declare const EdgeRuntime: {
  waitUntil(promise: Promise<unknown>): void;
};
