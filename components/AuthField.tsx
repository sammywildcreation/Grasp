"use client";

import { useId, useState } from "react";
import { Icon, type IconName } from "./Icon";

/** The glyph for each state of the show/hide control: a plain eye while the password is hidden, an eye struck through once it is shown. They MUST differ (the control once drew one eye for both). */
export function passwordToggleIcon(revealed: boolean): IconName {
  return revealed ? "eye-off" : "eye";
}

/**
 * The auth form field, measured off 380:10315.
 *
 * Deliberately not the product Input component: auth fields sit on bg/white-0
 * with a stroke/soft-200 border at radius 10 and carry a leading icon, where
 * the product input is a weak-ground box at radius 12. Two different controls
 * in the design, so two here.
 *
 * The password variant gets the eye toggle the frame draws.
 */
export function AuthField({
  label,
  name,
  type = "text",
  icon,
  placeholder,
  required = true,
  autoComplete,
  defaultValue,
  maxLength,
  value,
  onChange,
  invalid = false,
  variant = "auth",
  id: idProp,
}: {
  label: string;
  name: string;
  type?: "text" | "email" | "password";
  icon: IconName;
  placeholder?: string;
  required?: boolean;
  autoComplete?: string;
  defaultValue?: string;
  /** Longest value the box takes (the register form caps the name at `NAME_MAX`). */
  maxLength?: number;
  /** Controlled use (Settings > Change Password reads the value to show its rules live). Without `value` the field is uncontrolled, as it always was. */
  value?: string;
  onChange?: (value: string) => void;
  /** A refused value: the 2px error border (the Input's error treatment). */
  invalid?: boolean;
  /**
   * `auth` is the frame's field (white ground, hairline, radius 10). `settings` is the product field (`bg/weak-50`, radius 12, no visible border: the 7 Oct
   * ruling, as Input and Profile do), so Settings' password boxes match its other fields and still share THIS component's show/hide control.
   */
  variant?: "auth" | "settings";
  id?: string;
}) {
  const generated = useId();
  const id = idProp ?? generated;
  const [revealed, setRevealed] = useState(false);
  const isPassword = type === "password";
  const inputType = isPassword && revealed ? "text" : type;

  return (
    <div className="flex w-full flex-col gap-1">
      <label
        htmlFor={id}
        className="flex items-center gap-px text-ui-label font-normal text-text-strong-950"
      >
        {label}
        {required ? (
          <span aria-hidden="true" className="text-state-error-base">
            *
          </span>
        ) : null}
      </label>

      <div
        className={
          variant === "settings"
            ? `flex w-full items-center gap-2 rounded-12 border-2 bg-bg-weak-50 py-1.5 pl-3 pr-2.5 ${invalid ? "border-state-error-base" : "border-transparent focus-within:border-orange-500"}`
            : "flex w-full items-center gap-2 rounded-10 border border-stroke-soft-200 bg-bg-white-0 py-2.5 pl-3 pr-2.5 focus-within:border-orange-500"
        }
      >
        <Icon name={icon} className="size-5 text-text-soft-400" />
        <input
          id={id}
          name={name}
          type={inputType}
          required={required}
          autoComplete={autoComplete}
          {...(value !== undefined ? { value, onChange: (e: React.ChangeEvent<HTMLInputElement>) => onChange?.(e.target.value) } : { defaultValue })}
          aria-invalid={invalid || undefined}
          maxLength={maxLength}
          placeholder={placeholder}
          className="min-w-0 flex-1 bg-transparent text-ui-label text-text-strong-950 outline-none placeholder:text-text-soft-400"
        />
        {isPassword ? (
          // Show / hide. The state is stated in WORDS ("Show" / "Hide"), not only an icon, so it is unmistakable; it is a real button in the tab
          // order, named for a screen reader and reporting whether the password is currently visible. Hidden by default.
          <button
            type="button"
            onClick={() => setRevealed((v) => !v)}
            aria-pressed={revealed}
            aria-controls={id}
            aria-label={revealed ? "Hide password" : "Show password"}
            className="-my-1.5 flex min-h-11 shrink-0 items-center gap-1 rounded-8 px-1.5 text-caption font-medium text-text-sub-600 outline-none transition-colors hover:text-text-strong-950 focus-visible:ring-2 focus-visible:ring-orange-500 sm:my-0 sm:min-h-9"
          >
            <Icon name={passwordToggleIcon(revealed)} className="size-5" />
            {revealed ? "Hide" : "Show"}
          </button>
        ) : null}
      </div>
    </div>
  );
}
