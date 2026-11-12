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

7. **Make the password-reset email carry a code, not a link (12 Nov 2026; it was a link on 11 Nov).** Authentication → Email Templates →
   **Reset Password**. Replace the body so it shows the six-digit code, as the signup template does (item 4):

   ```
   <h2>Reset your Grasp password</h2>
   <p>Your code is <strong>{{ .Token }}</strong>. It only works once, and only for a short time.</p>
   ```

   There is no link in it, so **Site URL no longer matters for reset** (leave it set). The mail leaves through the same SMTP settings as the
   signup code (Resend). The code's length is the same **Email OTP Length** as signup (item 6, `6`), and the app's boxes are six.
   **Its lifetime is NOT proven to be 600 s.** `OTP expiry` (item 5) is documented as covering every email token, but a 2022 Supabase
   thread says cloud recovery tokens had a fixed 24 hours, and Sam saw the old reset link still open after ten minutes (that screen did not
   check the link on load, so it proves little). **To find out, request a code, wait eleven minutes and submit it:** "That code isn't right, or
   it has expired." means 600 s holds. If it is accepted, the code lives longer than the setting says, and that is a decision for Sam.

## Settings the code depends on

If any of these drift, something breaks quietly:

| Setting | Must be | Breaks how |
|---|---|---|
| Confirm signup template | uses `{{ .Token }}` | user gets a link, never a code |
| OTP expiry | `600` | the screen's copy becomes untrue |
| Email OTP Length | `6` | code cannot be typed into six boxes |
| Reset Password template | uses `{{ .Token }}` | the person gets a link or nothing, and has no code to type |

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

- **Apple sign-in** is removed (it needs a paid Apple developer account).
- **Google sign-in (12 Nov 2026) is live.** Authentication → Providers → Google
  is enabled with a web OAuth client; Google's own redirect is Supabase's
  `…/auth/v1/callback`. Grasp's return address is **`/auth/callback`**, and it
  must be in Authentication → URL Configuration → Redirect URLs for every
  origin the app runs on: `http://localhost:3000/**` covers development;
  production needs `https://<its domain>/auth/callback` (or `https://<its
  domain>/**`). A redirect outside the list is not followed: Supabase falls back
  to the Site URL and the sign-in looks like it did nothing. The Google Cloud
  OAuth client's *authorised redirect URI* stays the Supabase callback only;
  it never needs Grasp's own address.

## Region

The Supabase project is in `eu-west-2` (London). `vercel.json` pins the app's
functions to `lhr1`, the same city, so server-to-database calls stay in-region.

Moving either one without the other reintroduces a cross-continent round trip
on every query, which measured at roughly 200ms each from Lagos. If the
project region ever changes, change the Vercel region with it.
