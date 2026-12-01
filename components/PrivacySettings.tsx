"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AuthField } from "./AuthField";
import { Button } from "./Button";
import { InlineError } from "./InlineError";
import { PasswordChecklist } from "./PasswordChecklist";
import { Toast } from "./Toast";
import { changeMyPassword } from "@/app/(app)/actions";
import { CHANGE_PASSWORD_COPY as C, changeMessage, type ChangeOutcome } from "@/lib/change-password";
import { PASSWORD_MAX, passwordOk } from "@/lib/password-rules";

/**
 * Privacy & Security (frames `Settings- Privacy & security` `393:27191`, `Change Password` `393:27381`, and the error frame `393:27616`, whose red inline
 * notice is the error treatment here; its Delete panel is slice 4). **Only the Change Password row is built** (Sam, 1 Dec 2026): Delete Account is the
 * next slice and is NOT drawn, not even disabled, because a dead control is worse than an absent one.
 *
 * **The row:** the title and its line, the masked dots and an Edit button. Edit opens the form in place (the frame's second state): Current, New and
 * Confirm, each with the show/hide control auth uses (`AuthField`, the same component), the strength bar and live rules (`PasswordChecklist`, which
 * reads the one rule in `lib/password-rules.ts`), Discard and Save Changes.
 *
 * **An account with no password** (a Google sign-up that never set one) has nothing to change, and the reset flow already lets it set one by code (Sam ran it,
 * 1 Dec 2026), so there is NO second "Set a password" form and no Current Password field: where the Edit row would be there is one sentence with a link to
 * Forgot password on the sign-in page. Whether a password exists is the DATABASE's answer (`lib/account-password.ts`); when it cannot be asked, the section says
 * so and shows nothing to fill in.
 *
 * **Save** is off until the current password is typed, the new one meets every rule and the confirmation matches. The current password is verified with
 * a real sign-in on the server; a wrong one reads "That isn't your current password." in the error treatment of the error frame, and the field takes
 * the error border. On success the form closes and a toast says the password changed and that other devices were signed out (only when they were).
 *
 * Where it departs from the frames, each with its reason: the fields are on `bg/weak-50` (the 7 Oct ruling), not white with a border; the Edit label
 * is `orange/600` (the frame's `orange/500` text is 3.16:1) and is text only (the `edit-03` glyph is not exported, and icons are never drawn); the rules
 * heading reads "Must contain at least:" (the frame has a stray semicolon); there are FOUR rules, not three (the server also requires a lowercase
 * letter); the error is a bordered notice on `bg/weak-50` (the frame's `state/error/lighter` ground inverts to a solid block in dark).
 *
 * `fixture` is for the style guide only: nothing is sent, and the current password "wrong" is refused so the error can be seen.
 */
export type PrivacyPreview = { open?: boolean; current?: string; next?: string; confirm?: string; failure?: string | null; saved?: boolean };

export function PrivacySettings({
  hasPassword,
  fixture = false,
  preview,
}: {
  /** `null` means the database could not say: the section shows that and no form (never a guess). */
  hasPassword: boolean | null;
  fixture?: boolean;
  preview?: PrivacyPreview;
}) {
  const [open, setOpen] = useState(preview?.open ?? false);
  const [current, setCurrent] = useState(preview?.current ?? "");
  const [next, setNext] = useState(preview?.next ?? "");
  const [confirm, setConfirm] = useState(preview?.confirm ?? "");
  const [failure, setFailure] = useState<string | null>(preview?.failure ?? null);
  const [wrongCurrent, setWrongCurrent] = useState(Boolean(preview?.failure && preview.failure === C.wrongCurrent));
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState<string | null>(preview?.saved ? C.done : null);

  useEffect(() => {
    if (!done) return;
    const t = setTimeout(() => setDone(null), 6000);
    return () => clearTimeout(t);
  }, [done]);

  const mismatch = confirm !== "" && confirm !== next;
  const canSave = current !== "" && passwordOk(next) && confirm === next && !saving;

  function close() {
    setOpen(false);
    setCurrent("");
    setNext("");
    setConfirm("");
    setFailure(null);
    setWrongCurrent(false);
  }

  async function save() {
    if (!canSave) return;
    setSaving(true);
    setFailure(null);
    setWrongCurrent(false);
    try {
      const result: ChangeOutcome = fixture
        ? await new Promise<ChangeOutcome>((r) =>
            setTimeout(() => r(current === "wrong" ? { ok: false, error: "wrong_current" } : { ok: true, othersSignedOut: true }), 300),
          )
        : await changeMyPassword({ current, next, confirm });
      if (!result.ok) {
        setFailure(changeMessage(result.error));
        setWrongCurrent(result.error === "wrong_current");
        return;
      }
      close();
      setDone(result.othersSignedOut ? C.done : C.doneOthersKept);
    } catch {
      // The raw error is never shown (the standing rule).
      setFailure(C.unreachable);
    } finally {
      setSaving(false);
    }
  }

  return (
    <section aria-labelledby="privacy-settings-title" className="flex flex-col gap-6 rounded-12 bg-bg-white-0 p-4 lg:p-6">
      <h2 id="privacy-settings-title" className="text-onest-medium-md text-text-strong-950">
        Privacy &amp; Security
      </h2>

      <div className="flex flex-col gap-4" data-change-password>
        {hasPassword === null ? (
          <div className="flex flex-col gap-3" data-password-unknown>
            <h3 className="text-onest-medium-xs text-text-strong-950">{C.title}</h3>
            <InlineError>{C.cannotTell}</InlineError>
          </div>
        ) : !hasPassword ? (
          <div className="flex flex-col gap-1" data-google-only>
            <h3 className="text-onest-medium-xs text-text-strong-950">{C.title}</h3>
            <p className="text-ui-label text-text-sub-600">
              {C.googleOnlyBefore}
              <Link href="/forgot-password" className="text-text-strong-950 underline">
                {C.googleOnlyLink}
              </Link>
              {C.googleOnlyAfter}
            </p>
          </div>
        ) : !open ? (
          <div className="flex items-start justify-between gap-4">
            <div className="flex min-w-0 flex-col gap-1">
              <h3 className="text-onest-medium-xs text-text-strong-950">{C.title}</h3>
              <p className="text-caption text-text-sub-600">{C.line}</p>
            </div>
            <div className="flex shrink-0 flex-col items-end gap-1">
              <span aria-hidden className="text-ui-label tracking-widest text-text-strong-950" data-password-dots>
                ••••••••••
              </span>
              <button
                type="button"
                onClick={() => setOpen(true)}
                className="flex min-h-11 items-center rounded-8 px-2 text-onest-medium-xs text-orange-600 hover:bg-hover-weak lg:min-h-8"
              >
                {C.edit}
              </button>
            </div>
          </div>
        ) : (
          <form
            className="flex flex-col gap-5"
            data-password-form
            onSubmit={(e) => {
              e.preventDefault();
              void save();
            }}
          >
            <div className="flex flex-col gap-1">
              <h3 className="text-onest-medium-xs text-text-strong-950">{C.title}</h3>
              <p className="text-caption text-text-sub-600">{C.line}</p>
            </div>
            <div className="flex flex-col gap-4">
              <AuthField
                variant="settings"
                label={C.current}
                name="currentPassword"
                type="password"
                icon="square-lock-02"
                autoComplete="current-password"
                value={current}
                onChange={(v) => {
                  setCurrent(v);
                  setWrongCurrent(false);
                }}
                invalid={wrongCurrent}
              />
              <AuthField
                variant="settings"
                label={C.next}
                name="newPassword"
                type="password"
                icon="square-lock-02"
                autoComplete="new-password"
                value={next}
                onChange={setNext}
                maxLength={PASSWORD_MAX}
              />
              <div className="flex flex-col gap-1.5">
                <AuthField
                  variant="settings"
                  label={C.confirm}
                  name="confirmPassword"
                  type="password"
                  icon="square-lock-02"
                  autoComplete="new-password"
                  value={confirm}
                  onChange={setConfirm}
                  maxLength={PASSWORD_MAX}
                  invalid={mismatch}
                />
                {mismatch ? (
                  <p role="alert" className="text-caption text-state-error-text" data-mismatch>
                    {C.mismatch}
                  </p>
                ) : null}
              </div>
            </div>
            <PasswordChecklist password={next} />
            {failure ? <InlineError>{failure}</InlineError> : null}
            <div className="grid grid-cols-2 items-center gap-3 sm:flex sm:flex-wrap sm:justify-end">
              <Button type="button" variant="ghost" onClick={close} disabled={saving} className="sm:min-w-32">
                {C.discard}
              </Button>
              <Button type="submit" variant="primary" disabled={!canSave} aria-busy={saving || undefined} className="sm:min-w-40">
                {saving ? C.saving : C.save}
              </Button>
            </div>
          </form>
        )}
      </div>

      {done ? (
        <span role="status" data-password-done className="self-start">
          <Toast message={done} />
        </span>
      ) : null}
    </section>
  );
}
