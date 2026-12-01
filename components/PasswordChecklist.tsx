import { Icon } from "./Icon";
import { PASSWORD_RULES_HEADING, passwordStatus } from "@/lib/password-rules";

/**
 * The strength bar and the live rules under Change Password (frame `393:27381`): a segmented bar that fills as rules are met, "Must contain at least:",
 * and one line per rule with a mark that says met or not. It reads `lib/password-rules.ts` and holds no rule of its own, so the list can never differ from
 * what the server is asked to enforce.
 *
 * Colour never carries the state alone: a met rule has a check on a green disc and its text in strong ink, an unmet one a cross on a grey disc and its text
 * in the body grey, and each line has its state in words for a screen reader. The bar is `aria-hidden` (the lines say it all). The bar's colour
 * steps from the error red (one rule or none) through the brand orange (some) to the success green (all), on tokens that behave in both themes.
 */
export function PasswordChecklist({ password }: { password: string }) {
  const rules = passwordStatus(password);
  const met = rules.filter((r) => r.met).length;
  const tone = met === rules.length ? "bg-state-success-base" : met <= 1 ? "bg-state-error-base" : "bg-orange-500";
  return (
    <div className="flex flex-col gap-3" data-password-checklist>
      <div aria-hidden className="grid gap-2" style={{ gridTemplateColumns: `repeat(${rules.length}, minmax(0, 1fr))` }}>
        {rules.map((r, i) => (
          <span key={r.id} data-segment={i < met ? "on" : "off"} className={`h-1 rounded-full ${i < met ? tone : "bg-bg-soft-200"}`} />
        ))}
      </div>
      <p className="text-caption text-text-sub-600">{PASSWORD_RULES_HEADING}</p>
      <ul className="flex flex-col gap-2">
        {rules.map((r) => (
          <li key={r.id} data-rule={r.id} data-met={r.met} className="flex items-center gap-2 text-caption">
            <span
              aria-hidden
              className={`flex size-4 shrink-0 items-center justify-center rounded-full ${r.met ? "bg-state-success-base text-text-on-primary" : "bg-bg-soft-200 text-text-sub-600"}`}
            >
              <Icon name={r.met ? "check" : "cancel-01"} className="size-3" />
            </span>
            <span className={r.met ? "text-text-strong-950" : "text-text-sub-600"}>
              {r.label}
              <span className="sr-only">{r.met ? " (met)" : " (not met yet)"}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
