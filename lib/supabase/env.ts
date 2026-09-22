/**
 * The two values every Supabase client needs. Both are public — the anon key is
 * designed to be shipped to the browser, and it is only safe because RLS is on
 * every table. Nothing here is a secret; the service role key is not read
 * anywhere in this app and must never be.
 */
export function supabaseEnv() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !key) {
    throw new Error(
      "Supabase is not configured. Copy .env.local.example to .env.local and " +
        "fill in NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY " +
        "from your project's API settings.",
    );
  }

  return { url, key };
}

/** True when the app has enough configuration to talk to Supabase at all. */
export function isSupabaseConfigured() {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  );
}
