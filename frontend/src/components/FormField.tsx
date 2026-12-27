import type { ReactNode } from "react";

type FormFieldProps = {
  id: string;
  label: string;
  hint?: ReactNode;
  error?: string;
  children: ReactNode;
};

/**
 * A label, the field itself, an optional hint and the error message (W5 38-46). The field
 * inside must use the same id and point aria-describedby at describedBy(id, ...).
 */
export default function FormField({ id, label, hint, error, children }: FormFieldProps) {
  return (
    <div className="form-field">
      <label htmlFor={id} className="form-label">
        {label}
      </label>
      {children}
      {hint ? (
        <p id={`${id}-hint`} className="form-hint">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-error`} className="form-error">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/** The ids of the hint and error under a field, for its aria-describedby attribute. */
export function describedBy(
  id: string,
  hasHint: boolean,
  error: string | undefined,
): string | undefined {
  const ids = [hasHint ? `${id}-hint` : "", error ? `${id}-error` : ""].filter(
    (part) => part !== "",
  );
  return ids.length > 0 ? ids.join(" ") : undefined;
}

/** Moves the cursor to the first field (in form order) that has an error. */
export function focusFirstError(errors: Record<string, string>, order: string[]) {
  const first = order.filter((field) => errors[field] !== undefined)[0];
  if (first !== undefined) {
    document.getElementById(first)?.focus();
  }
}
