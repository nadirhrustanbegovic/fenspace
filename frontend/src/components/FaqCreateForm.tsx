import { useState, type FormEvent } from "react";
import { postJson } from "../api.ts";
import { FAQ_DETAILS_MAX_LENGTH, QUESTION_TITLE_MAX_LENGTH, titleProblem } from "../qaLimits.ts";
import type { FieldErrors } from "../types.ts";
import FormField, { describedBy, focusFirstError } from "./FormField.tsx";
import Icon from "./Icon.tsx";
import styles from "./FaqCreateForm.module.css";

const FIELD_ORDER = ["faq-title", "faq-details"];

/** Moderators add recurring questions to a course's FAQ (brief §6B). Hidden until opened. */
export default function FaqCreateForm({
  courseId,
  onCreated,
}: {
  courseId: number;
  onCreated: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [details, setDetails] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  if (!open) {
    return (
      <p className={styles.open}>
        <button type="button" className="button button-outline" onClick={() => setOpen(true)}>
          <Icon name="plus" size={18} /> Add FAQ entry
        </button>
      </p>
    );
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const problem = titleProblem(title);
    if (problem !== null) {
      setErrors({ "faq-title": problem });
      document.getElementById("faq-title")?.focus();
      return;
    }
    setSaving(true);
    setFormError(null);
    const result = await postJson<{ questionId: number }>(`/api/courses/${courseId}/faq`, {
      title: title,
      details: details,
    });
    setSaving(false);
    if (result.ok) {
      setTitle("");
      setDetails("");
      setErrors({});
      setOpen(false);
      onCreated();
      return;
    }
    const fieldErrors: FieldErrors = {};
    if (result.fields.title) {
      fieldErrors["faq-title"] = result.fields.title;
    }
    if (result.fields.details) {
      fieldErrors["faq-details"] = result.fields.details;
    }
    setErrors(fieldErrors);
    setFormError(result.error);
    focusFirstError(fieldErrors, FIELD_ORDER);
  }

  return (
    <form onSubmit={submit} noValidate className={`card ${styles.form}`}>
      <h2 className={styles.heading}>New FAQ entry</h2>
      {formError ? (
        <div className="alert alert-error" role="alert">
          {formError}
        </div>
      ) : null}
      <FormField id="faq-title" label="Question" error={errors["faq-title"]}>
        <input
          id="faq-title"
          className="input"
          value={title}
          maxLength={QUESTION_TITLE_MAX_LENGTH}
          placeholder="e.g. Is the final exam cumulative?"
          aria-invalid={errors["faq-title"] ? true : undefined}
          aria-describedby={describedBy("faq-title", false, errors["faq-title"])}
          onChange={(event) => setTitle(event.target.value)}
        />
      </FormField>
      <FormField
        id="faq-details"
        label="Details (optional)"
        hint="Students answer it; the most upvoted answer is shown first."
        error={errors["faq-details"]}
      >
        <textarea
          id="faq-details"
          className="input"
          rows={3}
          value={details}
          maxLength={FAQ_DETAILS_MAX_LENGTH}
          aria-invalid={errors["faq-details"] ? true : undefined}
          aria-describedby={describedBy("faq-details", true, errors["faq-details"])}
          onChange={(event) => setDetails(event.target.value)}
        />
      </FormField>
      <div className="button-row">
        <button type="submit" className="button" disabled={saving}>
          {saving ? "Adding…" : "Add to FAQ"}
        </button>
        <button type="button" className="button button-outline" onClick={() => setOpen(false)}>
          Cancel
        </button>
      </div>
    </form>
  );
}
