/// <reference path="../_shared/edge-runtime.d.ts" />
/**
 * delete-account (Settings slice four, 1 Dec 2026). Deletes the CALLER's account: their files in Storage first, then the auth user, which takes every row with it
 * (`_shared/delete-account.ts` holds the order and the failure rules; `_testing/account-cascade.test.ts` proves the rows).
 *
 * WHO: the id is the verified caller's own (`auth.getUser(token)` asks Auth to verify the token), never anything in the body: there is no way to name someone else. The anon
 * key is a valid token too and has no user, so it is refused. NO PASSWORD is asked for (Sam's ruling): a Google account has none, and the warning panel is the confirmation.
 *
 * It needs the service role (to delete an auth user and to list and remove another role's files), which is why this is a function: that key lives in the function's
 * secrets and never in the browser. Answers: 200 `{ ok: true }`; 502 `{ ok: false, error: "storage_failed" }` (nothing about the account changed); 500 `{ ok: false, error: "delete_failed" }`
 * (the files are gone, the account is not); 401 not signed in. Nothing in a log names a file or a person.
 */
import { callerClient, serviceClient, CORS, json } from "../_shared/clients.ts";
import { deleteAccount } from "../_shared/delete-account.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const auth = req.headers.get("Authorization");
  if (!auth) return json({ error: "Missing Authorization header" }, 401);
  const token = auth.replace(/^Bearer\s+/i, "");

  const { data, error } = await callerClient(auth).auth.getUser(token);
  const userId = data?.user?.id;
  if (error || !userId) return json({ ok: false, error: "not_signed_in" }, 401);

  const admin = serviceClient();
  const outcome = await deleteAccount(
    {
      storage: {
        list: (bucket, prefix, opts) => admin.storage.from(bucket).list(prefix, { limit: opts.limit, offset: opts.offset }),
        remove: (bucket, paths) => admin.storage.from(bucket).remove(paths),
      },
      deleteUser: (id) => admin.auth.admin.deleteUser(id),
      log: (line) => console.warn(line),
    },
    userId,
  );
  console.log(`delete-account: ${outcome.ok ? "deleted" : outcome.error} (${outcome.removed} files removed)`);
  if (outcome.ok) return json({ ok: true });
  return json({ ok: false, error: outcome.error }, outcome.error === "storage_failed" ? 502 : 500);
});
