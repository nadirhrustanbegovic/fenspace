import { useState, type FormEvent } from "react";
import type { ApiResult } from "../api.ts";
import FormField, { describedBy } from "./FormField.tsx";

type TextEditFormProps = {
  /** id of the text box; also the start of its hint and error ids. */
  id: string;
  label: string;
  initial: string;
  minLength: number;
  maxLength: number;
  /** Shown when the text is empty, such as "Write a reply." */
  emptyMessage: string;
  submitLabel: string;
  busyLabel: string;
  rows?: number;
  /** Shown under the text box, such as who will see a reason. */
  hint?: string;
  /** The field the server names in its error, such as "reason". */
  field?: string;
  /** Styles the submit button, such as "button-danger" for hiding a post. */
  submitClassName?: string;
  /** Sends the text; the server checks it again. */
  onSubmit: (text: string) => Promise<ApiResult<unknown>>;
  onDone: () => void;
  onCancel: () => void;
};

/**
 * One text box with Save and Cancel: replies, editing answers and replies, and the reasons
 * moderators give (D-51).
 */
export default function TextEditForm({
  id,
  label,
  initial,
  minLength,
  maxLength,
  emptyMessage,
  submitLabel,
  busyLabel,
  rows = 3,
  hint,
  field = "body",
  submitClassName = "",
  onSubmit,
  onDone,
  onCancel,
}: TextEditFormProps) {
  const [text, setText] = useState(initial);
  const [error, setError] = useState<string | undefined>(undefined);
  const [sending, setSending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = text.trim();
    if (trimmed.length < minLength) {
      setError(trimmed === "" ? emptyMessage : `Use at least ${minLength} characters.`);
      document.getElementById(id)?.focus();
      return;
    }
    setSending(true);
    const result = await onSubmit(text);
    setSending(false);
    if (result.ok) {
      onDone();
      return;
    }
    setError(result.fields[field] ?? result.error);
    document.getElementById(id)?.focus();
  }

  return (
    <form onSubmit={submit} noValidate>
      <FormField id={id} label={label} hint={hint} error={error}>
        <textarea
          id={id}
          className="input"
          rows={rows}
          value={text}
          maxLength={maxLength}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy(id, hint !== undefined, error)}
          onChange={(event) => setText(event.target.value)}
        />
      </FormField>
      <div className="button-row">
        <button
          type="submit"
          className={`button button-small ${submitClassName}`}
          disabled={sending}
        >
          {sending ? busyLabel : submitLabel}
        </button>
        <button type="button" className="button button-outline button-small" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}
