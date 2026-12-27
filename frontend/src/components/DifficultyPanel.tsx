import { useState, type FormEvent } from "react";
import { sendJson } from "../api.ts";
import { pluralize } from "../format.ts";
import type { Difficulty, DifficultyRow, RatingSummary } from "../types.ts";
import styles from "./DifficultyPanel.module.css";

const LABELS = ["", "Very easy", "Easy", "Moderate", "Difficult", "Very difficult"];
const SCORES = [1, 2, 3, 4, 5];

/** "3.4 / 5 · Moderate · 12 ratings", or "Not enough ratings yet." */
function Summary({ summary }: { summary: RatingSummary }) {
  if (summary.status === "insufficient") {
    return <span className="muted">Not enough ratings yet.</span>;
  }
  return (
    <span>
      <strong className={styles.average}>{summary.average}</strong> / 5 ·{" "}
      {LABELS[Math.round(summary.average)]} · {pluralize(summary.count, "rating")}
    </span>
  );
}

/** One semester and instructor, with the student's own rating form. */
function RowItem({ row, onSaved }: { row: DifficultyRow; onSaved: () => void }) {
  const [score, setScore] = useState(row.yourScore === null ? "" : String(row.yourScore));
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const selectId = `rating-${row.offeringId}`;

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (score === "") {
      setError("Choose a difficulty from 1 to 5.");
      document.getElementById(selectId)?.focus();
      return;
    }
    setSaving(true);
    setError(null);
    setMessage(null);
    const result = await sendJson<{ difficulty: Difficulty }>(
      "PUT",
      `/api/offerings/${row.offeringId}/rating`,
      { score: Number(score) },
    );
    setSaving(false);
    if (result.ok) {
      setMessage("Thanks, your rating was saved.");
      onSaved();
    } else {
      setError(result.fields.score ?? result.error);
    }
  }

  return (
    <>
      <h3 className={styles.rowTitle}>
        {row.periodLabel} · {row.instructorName}
      </h3>
      <p className={styles.rowSummary}>
        <Summary summary={row.summary} />
      </p>
      {row.canRate ? (
        <form onSubmit={save} noValidate className={styles.form}>
          <label htmlFor={selectId} className={styles.label}>
            Your rating
          </label>{" "}
          <select
            id={selectId}
            className={`input ${styles.select}`}
            value={score}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${selectId}-error` : undefined}
            onChange={(event) => setScore(event.target.value)}
          >
            <option value="">Choose…</option>
            {SCORES.map((value) => (
              <option key={value} value={String(value)}>
                {value} – {LABELS[value]}
              </option>
            ))}
          </select>{" "}
          <button type="submit" className="button button-outline button-small" disabled={saving}>
            {saving ? "Saving…" : row.yourScore === null ? "Rate" : "Update"}
          </button>
          {error ? (
            <p id={`${selectId}-error`} className="form-error">
              {error}
            </p>
          ) : null}
          {message ? (
            <p role="status" className={styles.saved}>
              {message}
            </p>
          ) : null}
        </form>
      ) : (
        <p className={styles.closed}>You can rate this semester once it has started.</p>
      )}
    </>
  );
}

/**
 * Difficulty ratings (brief §6A): per semester and instructor, from 1 (very easy) to 5 (very
 * difficult). Only averages are shown, and only once enough students rated (D-22).
 */
export default function DifficultyPanel({
  difficulty,
  onSaved,
}: {
  difficulty: Difficulty;
  onSaved: () => void;
}) {
  return (
    <section aria-labelledby="difficulty-heading" className={`card ${styles.panel}`}>
      <h2 id="difficulty-heading" className={styles.heading}>
        Difficulty
      </h2>
      <p className={styles.intro}>
        From 1 (very easy) to 5 (very difficult). Averages appear once at least{" "}
        {difficulty.threshold} students have rated; nobody sees who gave which rating.
      </p>
      <p className={styles.overall}>
        <span className={styles.overallLabel}>All semesters:</span>{" "}
        <Summary summary={difficulty.overall} />
      </p>
      {difficulty.rows.length === 0 ? (
        <p className={styles.closed}>
          Ratings open once an instructor is listed for a semester of this course.
        </p>
      ) : (
        <ul className={styles.rows}>
          {difficulty.rows.map((row) => (
            <li key={row.offeringId}>
              <RowItem row={row} onSaved={onSaved} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
