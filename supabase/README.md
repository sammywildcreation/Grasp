# Supabase setup

The migrations in `migrations/` are the schema. They have not been applied to
anything yet — there is no project, and this machine has no Docker, Supabase
CLI or psql to run them against.

## What Sam needs to do

1. **Create the project.** supabase.com → new project. This needs your account
   and a database password, so it is yours to do, not something to hand over.

2. **Put the keys in `.env.local`.** Copy `.env.local.example` to `.env.local`
   and fill in the project URL and the anon key from Project Settings → API.
   Both are public values.

3. **Apply the migrations.**

   ```bash
   npx supabase link --project-ref <your-project-ref>
   npx supabase db push
   ```

   The CLI is deliberately not a dependency of this repo — `npx` fetches it on
   demand rather than pinning another thing that breaks later.

4. **Turn the confirmation email into a 6-digit code.** Authentication → Email
   Templates → Confirm signup. By default Supabase sends a magic link. The
   design sends a code, so the template body needs `{{ .Token }}` rather than
   `{{ .ConfirmationURL }}`.

5. **Set the code to expire in 10 minutes.** Authentication → Providers →
   Email → OTP expiry, set to `600` seconds. The OTP screen says "It expires in
   10 minutes" and "Codes last 10 minutes", and Supabase's default is an hour,
   so without this the screen is lying.

6. **Set Email OTP Length to 6.** Authentication → Providers → Email. The
   default sends 8 digits and the design draws six boxes, so the code does not
   fit the screen — found on the first real signup. The six boxes are fixed in
   `OtpForm.tsx`, so if this setting ever drifts back the code becomes
   physically unenterable rather than merely ugly.

7. **Point the password-reset email at the app (11 Nov 2026).** Authentication → Email Templates → **Reset Password**. The default link goes
   through Supabase's own verify page. The app needs the token itself, because it is spent when the new password is submitted and not when the
   page loads (an email scanner that opens the link would otherwise use it up). Replace the link in the template body with:

   ```
   <a href="{{ .SiteURL }}/reset-password?token_hash={{ .TokenHash }}&type=recovery">Reset password</a>
   ```

   **Site URL** (Authentication → URL Configuration) must be the app's real address (`http://localhost:3000` in development), because the
   template builds the link from it. The mail leaves through the same SMTP settings as the signup code (Resend); there is no second mail path.
   **The link lives as long as OTP expiry (item 5), 10 minutes**: the Figma frame's "30 minutes" is not true of this project, and the app does
   not say a number.

## Settings the code depends on

If any of these drift, something breaks quietly:

| Setting | Must be | Breaks how |
|---|---|---|
| Confirm signup template | uses `{{ .Token }}` | user gets a link, never a code |
| OTP expiry | `600` | the screen's copy becomes untrue |
| Email OTP Length | `6` | code cannot be typed into six boxes |
| Reset Password template | link is `{{ .SiteURL }}/reset-password?token_hash={{ .TokenHash }}&type=recovery` | the link lands on Supabase's page or a 404 and nobody can reset |
| Site URL | the app's real address | the reset link points nowhere |

## Secrets the Edge Functions read

`ANTHROPIC_API_KEY` is read by `generate-summary` through `Deno.env.get`, and
**that is the only place in the project that reads it**. It is not in
`.env.local`, nothing in the Next.js app touches it, and putting it there does
nothing — the function runs on Supabase and reads Supabase's own secret store.

Set it with either of these; both go over HTTPS to `api.supabase.com`, so
neither needs the Postgres port that `db push` needs:

```bash
supabase secrets set ANTHROPIC_API_KEY=sk-ant-...
```

Or Dashboard → **Project Settings → Edge Functions → Secrets** → Add new
secret. (On some dashboard versions this sits under **Edge Functions → Secrets**
in the left nav instead.)

A function picks up a changed secret on its next cold start. Redeploy after
changing it rather than waiting to find out:

```bash
supabase functions deploy generate-summary
```

Check what is set without printing values:

```bash
supabase secrets list
```

**If the key is ever rotated, this is the only place that needs changing.** It
has never been in the repo — `.env.local` is gitignored and `git log -S sk-ant`
across all branches returns nothing — so a rotation needs no history rewrite.

## What is still open

- **Google and Apple sign-in** are drawn on the auth frames and rendered
  disabled, because no OAuth provider is configured. Each needs credentials
  from Google and Apple and a redirect URL, which is your account work again.

## Region

The Supabase project is in `eu-west-2` (London). `vercel.json` pins the app's
functions to `lhr1`, the same city, so server-to-database calls stay in-region.

Moving either one without the other reintroduces a cross-continent round trip
on every query, which measured at roughly 200ms each from Lagos. If the
project region ever changes, change the Vercel region with it.
