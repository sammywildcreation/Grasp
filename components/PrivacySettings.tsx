"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AuthField } from "./AuthField";
import { Icon } from "./Icon";
import { Button } from "./Button";
import { InlineError } from "./InlineError";
import { PasswordChecklist } from "./PasswordChecklist";
import { Toast } from "./Toast";
import { changeMyPassword, deleteMyAccount } from "@/app/(app)/actions";
import { CHANGE_PASSWORD_COPY as C, changeMessage, type ChangeOutcome } from "@/lib/change-password";
import { DELETE_ACCOUNT_COPY as D, deleteMessage, type DeleteResult } from "@/lib/delete-account";
import { PASSWORD_MAX, passwordOk } from "@/lib/password-rules";

/**
 * Privacy & Security (frames `Settings- Privacy & security` `393:27191`, `Change Password` `393:27381`, and the error frame `393:27616`, whose red inline
 * notice is the error treatment for a wrong password, and its Delete panel is the design for Delete Account). Change Password was slice three; Delete Account is slice four.
 *
 * **Delete Account (slice four)** sits below, under a hairline: the title and line, and a red Delete button. It opens a warning IN PLACE (the frame's red notice "This action cannot be undone.", Sam's body
 * copy, Discard and a red Delete Account): **NO PASSWORD is asked for, for anyone** (a Google account has none), and the panel is the confirmation. Focus opens on Discard. It is independent of
 * whether the account has a password. The work is the `delete-account` function; on success the page does a full load to the sign-in page, which says the account is gone.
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
export type PrivacyPreview = {
  open?: boolean; current?: string; next?: string; confirm?: string; failure?: string | null; saved?: boolean;
  /** Delete Account: the warning panel open, a failure already showing, and what a press of "Delete Account" does in the style guide (nothing is ever sent). */
  deleteOpen?: boolean;
  deleteFailure?: string | null;
  deleteOutcome?: DeleteResult;
};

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
  // Delete Account. Nothing is typed (no password: Sam's ruling); the panel is the confirmation.
  const [confirming, setConfirming] = useState(preview?.deleteOpen ?? false);
  const [deleting, setDeleting] = useState(false);
  const [deleteFailure, setDeleteFailure] = useState<string | null>(preview?.deleteFailure ?? null);
  const [deletedFixture, setDeletedFixture] = useState(false);
  const deleteButtons = useRef<HTMLDivElement>(null);
  // Opening the warning puts focus on the SAFE button, as the source delete's confirm does ("Keep it"): the key already under a finger must not be the destructive one.
  useEffect(() => {
    if (confirming) deleteButtons.current?.querySelector<HTMLButtonElement>("button")?.focus(); // the first button is Discard
  }, [confirming]);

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

  function closeDelete() {
    setConfirming(false);
    setDeleteFailure(null);
  }

  async function deleteAccount() {
    if (deleting) return;
    setDeleting(true);
    setDeleteFailure(null);
    try {
      const result: DeleteResult = fixture
        ? await new Promise<DeleteResult>((r) => setTimeout(() => r(preview?.deleteOutcome ?? { ok: true }), 300))
        : await deleteMyAccount();
      if (result.ok) {
        // The account is gone. A full page load to the sign-in page (not a client navigation): nothing of the signed-in app stays in memory, and the page says it happened.
        if (fixture) {
          setDeletedFixture(true);
          setConfirming(false);
        } else {
          window.location.assign(D.after);
        }
        return;
      }
      setDeleteFailure(deleteMessage(result.error));
    } catch {
      // The raw error is never shown (the standing rule).
      setDeleteFailure(D.unreachable);
    } finally {
      setDeleting(false);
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

      <hr className="border-stroke-soft-200" />

      <div className="flex flex-col gap-4" data-delete-account>
        {!confirming ? (
          <div className="flex items-start justify-between gap-4">
            <div className="flex min-w-0 flex-col gap-1">
              <h3 className="text-onest-medium-xs text-text-strong-950">{D.title}</h3>
              <p className="text-caption text-text-sub-600">{D.line}</p>
            </div>
            <button
              type="button"
              onClick={() => setConfirming(true)}
              className="flex min-h-11 shrink-0 items-center gap-1.5 rounded-8 px-2 text-onest-medium-xs text-state-error-text hover:bg-hover-weak lg:min-h-8"
            >
              <Icon name="delete-02" className="size-4" />
              {D.open}
            </button>
          </div>
        ) : (
          <div className="flex flex-col gap-4" data-delete-panel>
            <div className="flex flex-col gap-1">
              <h3 className="text-onest-medium-xs text-text-strong-950">{D.title}</h3>
              <p className="text-caption text-text-sub-600">{D.line}</p>
            </div>
            <InlineError>{D.heading}</InlineError>
            <p className="text-ui-label text-text-sub-600" data-delete-body>
              {D.body}
            </p>
            {deleteFailure ? <InlineError>{deleteFailure}</InlineError> : null}
            <div ref={deleteButtons} className="grid grid-cols-2 items-center gap-3 sm:flex sm:flex-wrap sm:justify-end">
              <Button type="button" variant="ghost" onClick={closeDelete} disabled={deleting} className="sm:min-w-32">
                {D.discard}
              </Button>
              <Button type="button" variant="destructive" onClick={() => void deleteAccount()} disabled={deleting} aria-busy={deleting || undefined} className="sm:min-w-40">
                {deleting ? D.deleting : D.confirm}
              </Button>
            </div>
          </div>
        )}
        {deletedFixture ? (
          <span role="status" data-delete-fixture-done className="self-start">
            <Toast message={D.deleted} />
          </span>
        ) : null}
      </div>
    </section>
  );
}
