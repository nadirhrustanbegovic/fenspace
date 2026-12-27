import { useState, type FormEvent } from "react";
import { postJson } from "../api.ts";
import { ANSWER_MAX_LENGTH, ANSWER_MIN_LENGTH } from "../qaLimits.ts";
import type { FieldErrors } from "../types.ts";
import FormField, { describedBy, focusFirstError } from "./FormField.tsx";
import styles from "./AnswerForm.module.css";

/**
 * Writing a new answer. FAQ answers can say which semester they are based on, so older advice
 * is recognisable (brief §6B).
 */
export default function AnswerForm({
  questionId,
  semesters,
  onPosted,
}: {
  questionId: number;
  /** Null for discussion questions, which don't ask for a semester. */
  semesters: { id: number; label: string }[] | null;
  onPosted: () => void;
}) {
  const [body, setBody] = useState("");
  const [offeringId, setOfferingId] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = body.trim();
    if (trimmed.length < ANSWER_MIN_LENGTH) {
      setErrors({
        "answer-body":
          trimmed === "" ? "Write your answer." : `Use at least ${ANSWER_MIN_LENGTH} characters.`,
      });
      document.getElementById("answer-body")?.focus();
      return;
    }
    setSending(true);
    setFormError(null);
    const result = await postJson<{ answerId: number }>(`/api/questions/${questionId}/answers`, {
      body: body,
      offeringId: offeringId === "" ? null : Number(offeringId),
    });
    setSending(false);
    if (result.ok) {
      setBody("");
      setOfferingId("");
      setErrors({});
      onPosted();
      return;
    }
    const fieldErrors: FieldErrors = {};
    if (result.fields.body) {
      fieldErrors["answer-body"] = result.fields.body;
    }
    if (result.fields.offeringId) {
      fieldErrors["answer-semester"] = result.fields.offeringId;
    }
    setErrors(fieldErrors);
    setFormError(result.error);
    focusFirstError(fieldErrors, ["answer-body", "answer-semester"]);
  }

  return (
    <section aria-labelledby="your-answer-heading" className={`card ${styles.card}`}>
      <h2 id="your-answer-heading" className={styles.heading}>
        Your answer
      </h2>
      <form onSubmit={submit} noValidate>
        {formError ? (
          <div className="alert alert-error" role="alert">
            {formError}
          </div>
        ) : null}
        <FormField
          id="answer-body"
          label="Answer"
          hint="Share what worked for you. Be specific, and kind."
          error={errors["answer-body"]}
        >
          <textarea
            id="answer-body"
            className="input"
            rows={5}
            value={body}
            maxLength={ANSWER_MAX_LENGTH}
            aria-invalid={errors["answer-body"] ? true : undefined}
            aria-describedby={describedBy("answer-body", true, errors["answer-body"])}
            onChange={(event) => setBody(event.target.value)}
          />
        </FormField>
        {semesters !== null ? (
          <FormField
            id="answer-semester"
            label="Semester you took the course (optional)"
            error={errors["answer-semester"]}
          >
            <select
              id="answer-semester"
              className="input"
              value={offeringId}
              aria-invalid={errors["answer-semester"] ? true : undefined}
              aria-describedby={describedBy("answer-semester", false, errors["answer-semester"])}
              onChange={(event) => setOfferingId(event.target.value)}
            >
              <option value="">Not specific to a semester</option>
              {semesters.map((semester) => (
                <option key={semester.id} value={String(semester.id)}>
                  {semester.label}
                </option>
              ))}
            </select>
          </FormField>
        ) : null}
        <button type="submit" className="button" disabled={sending}>
          {sending ? "Posting…" : "Post answer"}
        </button>
      </form>
    </section>
  );
}
