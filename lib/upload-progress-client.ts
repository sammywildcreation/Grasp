import { createClient } from "@/lib/supabase/client";
import { supabaseEnv } from "@/lib/supabase/env";
import { setDefaultUploadConfig, uploadWithProgress, type UploadConfig } from "./upload-progress";

/**
 * The browser's wiring for `uploadWithProgress`: the project's storage address, its key, and the session's access token as the bearer (read from the
 * same client the rest of the screen uses, so a refreshed token is picked up). Kept apart from `upload-progress.ts` so that module stays pure and testable.
 */
function browserConfig(): UploadConfig {
  const { url, key } = supabaseEnv();
  const supabase = createClient();
  return {
    storageUrl: `${url.replace(/\/+$/, "")}/storage/v1`,
    apikey: key,
    bearer: async () => (await supabase.auth.getSession()).data.session?.access_token ?? key,
  };
}

setDefaultUploadConfig(browserConfig);

export { uploadWithProgress };
