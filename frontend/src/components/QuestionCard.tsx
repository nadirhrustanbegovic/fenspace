import { useState, type FormEvent } from "react";
import { postJson, sendJson } from "../api.ts";
import {
  FAQ_DETAILS_MAX_LENGTH,
  QUESTION_DETAILS_MAX_LENGTH,
  QUESTION_TITLE_MAX_LENGTH,
  titleProblem,
} from "../qaLimits.ts";
import type { FieldErrors, QuestionView } from "../types.ts";
import FormField, { describedBy, focusFirstError } from "./FormField.tsx";
import Icon from "./Icon.tsx";
import Lines from "./Lines.tsx";
import ModerationAction from "./ModerationAction.tsx";
import PostMeta from "./PostMeta.tsx";
import SafetyActions from "./SafetyActions.tsx";
import VoteButton from "./VoteButton.tsx";
import styles from "./QuestionCard.module.css";

const FIELD_ORDER = ["question-title", "question-details"];

/**
 * The question at the top of its page. The asker can edit or remove a discussion question;
 * others can report it. Moderators edit FAQ entries, move questions into the FAQ, lock
 * discussions and hide questions, giving a reason for locking and hiding (D-51).
 */
export default function QuestionCard({
  question,
  onChanged,
  onRemoved,
}: {
  question: QuestionView;
  onChanged: (notice: string | null) => void;
  /** After the question was removed or hidden, with the message to show. */
  onRemoved: (notice: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(question.title);
  const [details, setDetails] = useState(question.details ?? "");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isFaq = question.kind === "faq";

  function startEditing() {
    setTitle(question.title);
    setDetails(question.details ?? "");
    setErrors({});
    setError(null);
    setEditing(true);
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const problem = titleProblem(title);
    if (problem !== null) {
      setErrors({ "question-title": problem });
      document.getElementById("question-title")?.focus();
      return;
    }
    setBusy(true);
    const result = await sendJson<{ status: string }>("PATCH", `/api/questions/${question.id}`, {
      title: title,
      details: details,
    });
    setBusy(false);
    if (result.ok) {
      setEditing(false);
      onChanged(isFaq ? "The FAQ entry was updated." : "Your question was updated.");
      return;
    }
    const fieldErrors: FieldErrors = {};
    if (result.fields.title) {
      fieldErrors["question-title"] = result.fields.title;
    }
    if (result.fields.details) {
      fieldErrors["question-details"] = result.fields.details;
    }
    setErrors(fieldErrors);
    setError(result.error);
    focusFirstError(fieldErrors, FIELD_ORDER);
  }

  /** Runs one moderator or asker action and reports the result. */
  async function act(request: Promise<{ ok: boolean; error?: string }>, done: () => void) {
    setBusy(true);
    setError(null);
    const result = await request;
    setBusy(false);
    if (result.ok) {
      done();
    } else {
      setError(result.error ?? "Something went wrong. Please try again.");
    }
  }

  function remove() {
    const sure = window.confirm(
      "Remove your question? It will be removed for everyone, together with its answers. This can't be undone.",
    );
    if (sure) {
      act(sendJson("DELETE", `/api/questions/${question.id}`), () =>
        onRemoved("Your question was removed."),
      );
    }
  }

  function promote() {
    const sure = window.confirm(
      "Move this question into the course's FAQ? Its asker, answers and votes stay with it.",
    );
    if (sure) {
      act(postJson(`/api/questions/${question.id}/promote`, {}), () =>
        onChanged("The question is now part of the FAQ."),
      );
    }
  }

  return (
    <article aria-labelledby="question-title-heading" className={`card ${styles.card}`}>
      <p className={styles.badges}>
        <span className="badge badge-outline">{isFaq ? "FAQ" : "Discussion"}</span>
        {question.resolved ? <span className="badge">Resolved</span> : null}
        {question.locked ? (
          <span className="badge badge-outline">
            <Icon name="lock" size={14} /> Locked
          </span>
        ) : null}
      </p>

      {editing ? (
        <form onSubmit={save} noValidate>
          <h1 id="question-title-heading" className="visually-hidden">
            Edit “{question.title}”
          </h1>
          {error ? (
            <div className="alert alert-error" role="alert">
              {error}
            </div>
          ) : null}
          <FormField id="question-title" label="Question" error={errors["question-title"]}>
            <input
              id="question-title"
              className="input"
              value={title}
              maxLength={QUESTION_TITLE_MAX_LENGTH}
              aria-invalid={errors["question-title"] ? true : undefined}
              aria-describedby={describedBy("question-title", false, errors["question-title"])}
              onChange={(event) => setTitle(event.target.value)}
            />
          </FormField>
          <FormField
            id="question-details"
            label="Details (optional)"
            error={errors["question-details"]}
          >
            <textarea
              id="question-details"
              className="input"
              rows={5}
              value={details}
              maxLength={isFaq ? FAQ_DETAILS_MAX_LENGTH : QUESTION_DETAILS_MAX_LENGTH}
              aria-invalid={errors["question-details"] ? true : undefined}
              aria-describedby={describedBy("question-details", false, errors["question-details"])}
              onChange={(event) => setDetails(event.target.value)}
            />
          </FormField>
          <div className="button-row">
            <button type="submit" className="button button-small" disabled={busy}>
              {busy ? "Saving…" : "Save changes"}
            </button>
            <button
              type="button"
              className="button button-outline button-small"
              onClick={() => setEditing(false)}
            >
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <>
          <h1 id="question-title-heading" className={styles.title}>
            {question.title}
          </h1>
          {question.details !== null ? (
            <p className={styles.details}>
              <Lines text={question.details} />
            </p>
          ) : null}
          <PostMeta
            authorName={question.authorName}
            authorProfileId={question.authorProfileId}
            createdAt={question.createdAt}
            edited={question.edited}
            periodLabel={question.periodLabel}
            byWord={question.promoted ? "Asked by" : "by"}
          />
          {question.promoted ? (
            <p className={styles.note}>Moved into the FAQ from the discussion.</p>
          ) : null}
        </>
      )}

      {!editing ? (
        <div className={`button-row ${styles.actions}`}>
          {!isFaq ? (
            <VoteButton
              key={`${question.id}-${question.voteCount}-${question.viewerHasVoted}`}
              voteUrl={`/api/questions/${question.id}/vote`}
              subject={`the question “${question.title}”`}
              target="question"
              voteCount={question.voteCount}
              voted={question.viewerHasVoted}
              canVote={question.canVote}
              isOwn={question.isOwn}
            />
          ) : null}
          {question.canEdit ? (
            <button
              type="button"
              className="button button-ghost button-small"
              onClick={startEditing}
            >
              <Icon name="pencil" size={16} /> Edit
              <span className="visually-hidden"> the question</span>
            </button>
          ) : null}
          {question.canRemove ? (
            <button
              type="button"
              className="button button-danger button-small"
              disabled={busy}
              onClick={remove}
            >
              <Icon name="trash-2" size={16} /> Remove
              <span className="visually-hidden"> the question</span>
            </button>
          ) : null}
          {question.canPromote ? (
            <button
              type="button"
              className="button button-outline button-small"
              disabled={busy}
              onClick={promote}
            >
              <Icon name="list-plus" size={16} /> Move to FAQ
            </button>
          ) : null}
          {question.canLock ? (
            <ModerationAction
              id={`lock-${question.id}`}
              label={question.locked ? "Unlock" : "Lock discussion"}
              subject=""
              icon={question.locked ? "lock-open" : "lock"}
              reasonLabel={
                question.locked
                  ? "Why are you unlocking the discussion?"
                  : "Why are you locking the discussion?"
              }
              hint="Students see that the discussion is locked. The reason is kept in the audit log."
              submitLabel={question.locked ? "Unlock" : "Lock discussion"}
              busyLabel="Saving…"
              onSubmit={(reason) =>
                sendJson("PUT", `/api/questions/${question.id}/lock`, {
                  locked: !question.locked,
                  reason: reason,
                })
              }
              onDone={() =>
                onChanged(
                  question.locked ? "The discussion is open again." : "The discussion is locked.",
                )
              }
            />
          ) : null}
          <SafetyActions
            type="question"
            id={question.id}
            subject={`the question “${question.title}”`}
            flags={question}
            onHidden={onRemoved}
          />
        </div>
      ) : null}
      {error !== null && !editing ? (
        <p role="alert" className="form-error">
          {error}
        </p>
      ) : null}
    </article>
  );
}
