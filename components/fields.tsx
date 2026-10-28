import type {
  InputHTMLAttributes,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from "react";
import { useId } from "react";

export function Field({
  label,
  hint,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string }) {
  const hintId = useId();
  return (
    <label className="field">
      <span className="font-semibold">
        {label}
        {props.required ? " *" : ""}
      </span>
      <input
        aria-label={label}
        aria-describedby={hint ? hintId : undefined}
        {...props}
        className={`form-input ${props.className ?? ""}`}
      />
      {hint && (
        <span id={hintId} className="text-sm text-[var(--muted)]">
          {hint}
        </span>
      )}
    </label>
  );
}
export function Textarea({
  label,
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement> & { label: string }) {
  return (
    <label className="field">
      <span className="font-semibold">
        {label}
        {props.required ? " *" : ""}
      </span>
      <textarea aria-label={label} {...props} className="form-input min-h-32" />
    </label>
  );
}
export function Select({
  label,
  children,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement> & { label: string }) {
  return (
    <label className="field">
      <span className="font-semibold">{label}</span>
      <select aria-label={label} {...props} className="form-input">
        {children}
      </select>
    </label>
  );
}
export function Check({
  label,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  return (
    <label className="flex items-start gap-3">
      <input
        {...props}
        type="checkbox"
        className="mt-1 size-4 shrink-0 accent-[var(--green)]"
      />
      <span>{label}</span>
    </label>
  );
}
export function HoneyPot() {
  return (
    <div className="hidden" aria-hidden="true">
      <label>
        Website
        <input
          name="website"
          tabIndex={-1}
          autoComplete="off"
          defaultValue=""
        />
      </label>
    </div>
  );
}
