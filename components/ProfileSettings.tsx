"use client";

import { useEffect, useRef, useState } from "react";
import { Avatar, initialsOf } from "./Avatar";
import { Button } from "./Button";
import { InlineError } from "./InlineError";
import { Input } from "./Input";
import { Toast } from "./Toast";
import { createAvatarTicket, saveProfile } from "@/app/(app)/actions";
import { prepareAvatar } from "@/lib/avatar-image";
import { FEEDBACK_ADDRESS, feedbackHref, isFeedbackAddress } from "@/lib/feedback";
import { AVATAR_BUCKET, NAME_MAX, PROFILE_COPY, checkName } from "@/lib/profile";
import { createClient } from "@/lib/supabase/client";

/**
 * Profile Settings (frame "Settings profile settings", light `393:26193`, dark `426:36038`; the content `393:26353`). **Three fields, not the frame's six**
 * (Sam, 25 Nov 2026): the picture, Full Name (editable) and Email (READ-ONLY, for everyone, Google and email signups alike). Gender, phone and address
 * are out entirely. **Email change is not built** (ruled: two inboxes, two codes, an unbuilt in-between state and a template that is still a link, for
 * something almost no tester will do; built when someone asks): under the address one line says to get in touch, pointing at the feedback address when
 * `lib/feedback.ts` has one.
 *
 * Discard and Save Changes as drawn. They work on the whole form: a changed name, a picture just chosen, or a picture removed. Nothing is written
 * until Save. A chosen picture is checked, cropped to a centred square and shrunk to 512 by 512 in the BROWSER at the moment it is chosen
 * (`prepareAvatar`), so the bytes thrown away never cross the connection, and it is uploaded only on Save.
 *
 * Where it departs from the frame, each with its reason: the fields are on `bg/weak-50` like every field (the 7 Oct ruling), not white with a border;
 * the Email field has no red asterisk (it is not something to fill in); "Remove" beside Upload is not drawn but is needed, because a picture
 * that cannot be taken off is a trap (mine, flagged); Discard and Save are disabled until there is something to discard or save (a drawn state).
 *
 * `fixture` is for the style guide only: nothing is sent, so a gallery can never write a real profile.
 */
export type ProfileInitial = { fullName: string; avatarUrl: string | null; email: string };

export function ProfileSettings({
  initial,
  fixture = false,
  feedbackAddress = FEEDBACK_ADDRESS,
}: {
  initial: ProfileInitial;
  fixture?: boolean;
  feedbackAddress?: string;
}) {
  const [baseline, setBaseline] = useState({ fullName: initial.fullName, avatarUrl: initial.avatarUrl });
  const [name, setName] = useState(initial.fullName);
  // The picture staged but not yet saved: a prepared picture, or "removed". Null leaves the saved one as it is.
  const [staged, setStaged] = useState<{ blob: Blob; previewUrl: string } | "removed" | null>(null);
  const [pictureError, setPictureError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const previewUrl = staged && staged !== "removed" ? staged.previewUrl : null;

  // A preview URL holds the picture in memory until it is let go.
  useEffect(() => () => { if (previewUrl) URL.revokeObjectURL(previewUrl); }, [previewUrl]);
  useEffect(() => {
    if (!saved) return;
    const t = setTimeout(() => setSaved(false), 2500);
    return () => clearTimeout(t);
  }, [saved]);

  const shownUrl = staged === "removed" ? null : (previewUrl ?? baseline.avatarUrl);
  const nameCheck = checkName(name);
  const dirty = name.trim().replace(/\s+/g, " ") !== baseline.fullName || staged !== null;
  // Not an error to arrive on an empty name (an account with none): only once there is something to correct.
  const nameInvalid = !nameCheck.ok && (name !== "" || baseline.fullName !== "");
  const canSave = dirty && nameCheck.ok && !saving;

  async function choose(f: File | undefined) {
    if (!f) return;
    setPictureError(null);
    const result = await prepareAvatar(f);
    if (!result.ok) {
      setPictureError(result.reason === "type" ? PROFILE_COPY.badType : result.reason === "small" ? PROFILE_COPY.tooSmall : PROFILE_COPY.unreadable);
      return;
    }
    setStaged({ blob: result.blob, previewUrl: result.previewUrl });
  }

  function discard() {
    setName(baseline.fullName);
    setStaged(null);
    setPictureError(null);
    setFailure(null);
  }

  async function save() {
    if (!canSave || !nameCheck.ok) return;
    setSaving(true);
    setFailure(null);
    try {
      if (fixture) {
        await new Promise((r) => setTimeout(r, 300));
        setBaseline({ fullName: nameCheck.name, avatarUrl: staged === "removed" ? null : (previewUrl ?? baseline.avatarUrl) });
        setName(nameCheck.name);
        setStaged(null);
        setSaved(true);
        return;
      }
      let avatar: { path: string; bytes: number } | "remove" | null = null;
      if (staged === "removed") avatar = "remove";
      else if (staged) {
        const ticket = await createAvatarTicket();
        if (!ticket.ok) throw new Error(ticket.error);
        const { error } = await createClient().storage.from(AVATAR_BUCKET).uploadToSignedUrl(ticket.path, ticket.token, staged.blob, { contentType: "image/jpeg" });
        if (error) throw new Error(error.message);
        avatar = { path: ticket.path, bytes: staged.blob.size };
      }
      const res = await saveProfile({ fullName: nameCheck.name, avatar });
      if (!res.ok) {
        setFailure(res.error === "signed_out" ? PROFILE_COPY.signedOut : PROFILE_COPY.saveFailed);
        return;
      }
      setBaseline({ fullName: res.fullName, avatarUrl: res.avatarUrl });
      setName(res.fullName);
      setStaged(null);
      setSaved(true);
    } catch {
      // The raw error is never shown (the standing rule); the words say what happened.
      setFailure(PROFILE_COPY.saveFailed);
    } finally {
      setSaving(false);
    }
  }

  const initials = initialsOf(name.trim() || baseline.fullName || initial.email);
  const contact = isFeedbackAddress(feedbackAddress);

  return (
    <section aria-labelledby="profile-settings-title" className="flex flex-col gap-6 rounded-12 bg-bg-white-0 p-4 lg:p-6">
      <h2 id="profile-settings-title" className="text-onest-medium-md text-text-strong-950">
        {PROFILE_COPY.title}
      </h2>

      <div className="flex items-center gap-5" data-profile-picture>
        <Avatar initials={initials} url={shownUrl} className="size-16" textClass="text-onest-medium-md" />
        <div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-3 gap-y-2">
          <div className="min-w-0">
            <p className="text-onest-medium-sm text-text-strong-950">{PROFILE_COPY.picture}</p>
            <p className="text-ui-label text-text-sub-600">{PROFILE_COPY.pictureHint}</p>
          </div>
          <div className="flex items-center gap-2">
            {shownUrl ? (
              <Button type="button" variant="ghost" onClick={() => { setPictureError(null); setStaged("removed"); }} className="!h-10 !px-3">
                {PROFILE_COPY.remove}
              </Button>
            ) : null}
            <Button type="button" variant="ghost" onClick={() => file.current?.click()} className="!h-10 !px-3">
              {PROFILE_COPY.upload}
            </Button>
            <input
              ref={file}
              type="file"
              accept="image/png,image/jpeg"
              className="sr-only"
              tabIndex={-1}
              aria-label={PROFILE_COPY.picture}
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                void choose(f);
              }}
            />
          </div>
        </div>
      </div>
      {pictureError ? <InlineError>{pictureError}</InlineError> : null}

      <div className="flex flex-col gap-4 rounded-10 border border-stroke-soft-200 p-4 lg:p-6">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="profile-name" className="flex items-center gap-px text-ui-label text-text-strong-950">
            {PROFILE_COPY.fullName}
            <span aria-hidden="true" className="text-state-error-base">*</span>
          </label>
          <Input
            id="profile-name"
            name="fullName"
            value={name}
            maxLength={NAME_MAX}
            autoComplete="name"
            onChange={(e) => setName(e.target.value)}
            invalid={nameInvalid}
            helper={nameInvalid ? PROFILE_COPY.nameEmpty : undefined}
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="profile-email" className="text-ui-label text-text-strong-950">
            {PROFILE_COPY.email}
          </label>
          <Input id="profile-email" name="email" type="email" value={initial.email} readOnly aria-readonly="true" />
          <p className="text-caption text-text-sub-600" data-email-contact>
            {contact ? (
              <>
                To change your email address, write to{" "}
                <a href={feedbackHref(feedbackAddress)} className="break-all text-text-strong-950 underline">
                  {feedbackAddress.trim()}
                </a>
                .
              </>
            ) : (
              "To change your email address, get in touch."
            )}
          </p>
        </div>
      </div>

      {failure ? <InlineError>{failure}</InlineError> : null}

      <div className="grid grid-cols-2 items-center gap-3 sm:flex sm:flex-wrap sm:justify-end">
        {saved ? (
          <span role="status" data-profile-saved className="col-span-2 justify-self-end">
            <Toast message={PROFILE_COPY.saved} />
          </span>
        ) : null}
        <Button type="button" variant="ghost" onClick={discard} disabled={!dirty || saving} className="sm:min-w-32">
          {PROFILE_COPY.discard}
        </Button>
        <Button type="button" variant="primary" onClick={save} disabled={!canSave} aria-busy={saving || undefined} className="sm:min-w-40">
          {saving ? PROFILE_COPY.saving : PROFILE_COPY.save}
        </Button>
      </div>
    </section>
  );
}
