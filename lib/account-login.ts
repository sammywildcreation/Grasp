/**
 * Does this account have a password? Read from the verified token's `app_metadata`: GoTrue lists the sign-in methods an account has in `providers`
 * (`email` for a password, `google` for Google), and `provider` is the one it first used.
 *
 * **Only an account that is positively Google-only (it lists providers, and "email" is not among them) is treated as having no password.** Anything the
 * token does not say clearly (no metadata, an unreadable shape) is treated as HAVING one, because the cost of the other mistake is worse: a person with a
 * password would be told they have none and shown no way to change it. A Google account that has since set a password (by the reset code) lists "email"
 * once GoTrue records that identity; until it does, it is still pointed at Forgot password, which works.
 */
export function hasPasswordLogin(appMetadata: unknown): boolean {
  const m = (appMetadata && typeof appMetadata === "object" ? appMetadata : {}) as { providers?: unknown; provider?: unknown };
  const providers = Array.isArray(m.providers) ? m.providers.filter((p): p is string => typeof p === "string") : [];
  if (providers.length === 0) {
    // No list: fall back to the single provider if it is there, else assume a password.
    return typeof m.provider === "string" ? m.provider === "email" : true;
  }
  return providers.includes("email");
}
