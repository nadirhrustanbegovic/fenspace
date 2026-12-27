import { useState, type FormEvent } from "react";
import { postJson } from "../api.ts";
import { REPORT_DETAILS_MAX_LENGTH, REPORT_REASON_OPTIONS } from "../labels.ts";
import type { ContentType, FieldErrors } from "../types.ts";
import FormField, { describedBy } from "./FormField.tsx";
import Icon from "./Icon.tsx";
import styles from "./SafetyActions.module.css";

/**
 * "Report" on other people's posts. It opens a short form in place (radio buttons as in W5
 * 27-28) instead of a dialog. The author never learns who reported the post (D-51).
 */
export default function ReportButton({
  type,
  id,
  subject,
  reported,
}: {
  type: ContentType;
  id: number;
  /** What is reported, for the form's title and screen readers: "the answer by Lena". */
  subject: string;
  /** The viewer already reported it and the report is still open. */
  reported: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [details, setDetails] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const base = `report-${type}-${id}`;

  if (reported || sent) {
    return (
      <span className={styles.status} role="status">
        <Icon name="flag" size={16} />{" "}
        {sent ? "Reported. A moderator will look at it." : "Reported"}
      </span>
    );
  }

  if (!open) {
    return (
      <button
        type="button"
        className={`button button-ghost button-small ${styles.quiet}`}
        onClick={() => {
          setErrors({});
          setError(null);
          setOpen(true);
        }}
      >
        <Icon name="flag" size={16} /> Report
        <span className="visually-hidden"> {subject}</span>
      </button>
    );
  }

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (reason === "") {
      setErrors({ reason: "Choose a reason." });
      document.getElementById(`${base}-${REPORT_REASON_OPTIONS[0].value}`)?.focus();
      return;
    }
    setSending(true);
    setError(null);
    const result = await postJson<{ status: string }>("/api/reports", {
      targetType: type,
      targetId: id,
      reason: reason,
      details: details,
    });
    setSending(false);
    if (result.ok) {
      setSent(true);
      return;
    }
    setErrors(result.fields);
    setError(result.error);
  }

  const reasonErrorId = `${base}-reason-error`;
  return (
    <form onSubmit={send} noValidate className={styles.panel} aria-labelledby={`${base}-title`}>
      <p id={`${base}-title`} className={styles.panelTitle}>
        Report {subject}
      </p>
      <p className={styles.panelHint}>
        A moderator will look at it. The author won't see who reported it.
      </p>
      {error !== null ? (
        <div className="alert alert-error" role="alert">
          {error}
        </div>
      ) : null}
      <fieldset
        className={styles.choices}
        aria-describedby={errors.reason ? reasonErrorId : undefined}
      >
        <legend className="form-label">What's wrong?</legend>
        {REPORT_REASON_OPTIONS.map((option, index) => (
          <div key={option.value} className={`checkbox-field ${styles.choice}`}>
            <input
              id={`${base}-${option.value}`}
              type="radio"
              name={`${base}-reason`}
              value={option.value}
              checked={reason === option.value}
              autoFocus={index === 0}
              onChange={() => setReason(option.value)}
            />
            <label htmlFor={`${base}-${option.value}`}>{option.label}</label>
          </div>
        ))}
        {errors.reason ? (
          <p id={reasonErrorId} className="form-error">
            {errors.reason}
          </p>
        ) : null}
      </fieldset>
      <FormField id={`${base}-details`} label="Details (optional)" error={errors.details}>
        <textarea
          id={`${base}-details`}
          className="input"
          rows={3}
          value={details}
          maxLength={REPORT_DETAILS_MAX_LENGTH}
          aria-invalid={errors.details ? true : undefined}
          aria-describedby={describedBy(`${base}-details`, false, errors.details)}
          onChange={(event) => setDetails(event.target.value)}
        />
      </FormField>
      <div className="button-row">
        <button type="submit" className="button button-small" disabled={sending}>
          {sending ? "Sending…" : "Send report"}
        </button>
        <button
          type="button"
          className="button button-outline button-small"
          onClick={() => setOpen(false)}
        >
          Cancel
        </button>
      </div>
    </form>
  );
}
