import { useState } from "react";
import { postJson, sendJson } from "../api.ts";
import {
  ANSWER_MAX_LENGTH,
  ANSWER_MIN_LENGTH,
  REPLY_MAX_LENGTH,
  REPLY_MIN_LENGTH,
} from "../qaLimits.ts";
import type { AnswerView, QuestionView } from "../types.ts";
import Icon from "./Icon.tsx";
import Lines from "./Lines.tsx";
import PostMeta from "./PostMeta.tsx";
import ReplyItem from "./ReplyItem.tsx";
import SafetyActions from "./SafetyActions.tsx";
import TextEditForm from "./TextEditForm.tsx";
import VoteButton from "./VoteButton.tsx";
import styles from "./AnswerItem.module.css";

/**
 * One answer with its replies. The asker can accept it (D-24); its author can edit or remove
 * it; others can upvote it, reply and report it, and moderators hide it. Every action is
 * checked again by the server.
 */
export default function AnswerItem({
  answer,
  question,
  onChanged,
}: {
  answer: AnswerView;
  question: QuestionView;
  onChanged: (notice: string | null) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [replying, setReplying] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const headingId = `answer-${answer.id}-heading`;
  const author = answer.authorName ?? "a former student";

  async function toggleAccepted() {
    setBusy(true);
    setError(null);
    const result = await sendJson<{ acceptedAnswerId: number | null }>(
      "PUT",
      `/api/questions/${question.id}/accepted`,
      { answerId: answer.isAccepted ? null : answer.id },
    );
    setBusy(false);
    if (result.ok) {
      onChanged(
        answer.isAccepted
          ? "The answer is no longer marked as accepted."
          : "You accepted this answer. It's now shown first.",
      );
    } else {
      setError(result.error);
    }
  }

  async function remove() {
    const sure = window.confirm(
      "Remove your answer? It will be removed for everyone, together with its votes. This can't be undone.",
    );
    if (!sure) {
      return;
    }
    setBusy(true);
    setError(null);
    const result = await sendJson<{ status: string }>("DELETE", `/api/answers/${answer.id}`);
    setBusy(false);
    if (result.ok) {
      onChanged("Your answer was removed.");
    } else {
      setError(result.error);
    }
  }

  let className = `card ${styles.answer}`;
  if (answer.isAccepted) {
    className += ` ${styles.accepted}`;
  }

  return (
    <article
      id={`answer-${answer.id}`}
      tabIndex={-1}
      aria-labelledby={headingId}
      className={className}
    >
      <h3 id={headingId} className="visually-hidden">
        {answer.removed ? "Removed answer" : `Answer by ${author}`}
      </h3>

      {answer.removed ? (
        <p className={styles.removed}>This answer was removed by its author.</p>
      ) : (
        <>
          {answer.isAccepted || answer.isTopVoted || answer.isOwn ? (
            <p className={styles.badges}>
              {answer.isAccepted ? (
                <span className={`badge ${styles.acceptedBadge}`}>
                  <Icon name="circle-check" size={14} /> Accepted answer
                </span>
              ) : null}
              {answer.isTopVoted ? <span className="badge">Top voted</span> : null}
              {answer.isOwn ? <span className="badge badge-outline">Your answer</span> : null}
            </p>
          ) : null}

          {editing ? (
            <TextEditForm
              id={`answer-${answer.id}-edit`}
              label="Edit your answer"
              initial={answer.body ?? ""}
              minLength={ANSWER_MIN_LENGTH}
              maxLength={ANSWER_MAX_LENGTH}
              emptyMessage="Write your answer."
              submitLabel="Save answer"
              busyLabel="Saving…"
              rows={5}
              onSubmit={(text) => sendJson("PATCH", `/api/answers/${answer.id}`, { body: text })}
              onDone={() => {
                setEditing(false);
                onChanged(null);
              }}
              onCancel={() => setEditing(false)}
            />
          ) : (
            <p className={styles.body}>
              <Lines text={answer.body ?? ""} />
            </p>
          )}
          <PostMeta
            authorName={answer.authorName}
            authorProfileId={answer.authorProfileId}
            createdAt={answer.createdAt}
            edited={answer.edited}
            periodLabel={answer.periodLabel}
          />

          <div className={`button-row ${styles.actions}`}>
            <VoteButton
              key={`${answer.id}-${answer.voteCount}-${answer.viewerHasVoted}`}
              voteUrl={`/api/answers/${answer.id}/vote`}
              subject={`the answer by ${author}`}
              target="answer"
              voteCount={answer.voteCount}
              voted={answer.viewerHasVoted}
              canVote={answer.canVote}
              isOwn={answer.isOwn}
            />
            {question.canAccept ? (
              <button
                type="button"
                className="button button-outline button-small"
                aria-pressed={answer.isAccepted}
                disabled={busy}
                onClick={toggleAccepted}
              >
                <Icon name="circle-check" size={16} />{" "}
                {answer.isAccepted ? "Accepted" : "Accept answer"}
                <span className="visually-hidden"> by {author}</span>
              </button>
            ) : null}
            {answer.canReply && !replying ? (
              <button
                type="button"
                className="button button-ghost button-small"
                onClick={() => setReplying(true)}
              >
                <Icon name="reply" size={16} /> Reply
                <span className="visually-hidden"> to the answer by {author}</span>
              </button>
            ) : null}
            {answer.isOwn && !editing ? (
              <>
                <button
                  type="button"
                  className="button button-ghost button-small"
                  onClick={() => setEditing(true)}
                >
                  <Icon name="pencil" size={16} /> Edit
                  <span className="visually-hidden"> your answer</span>
                </button>
                <button
                  type="button"
                  className="button button-danger button-small"
                  disabled={busy}
                  onClick={remove}
                >
                  <Icon name="trash-2" size={16} /> Remove
                  <span className="visually-hidden"> your answer</span>
                </button>
              </>
            ) : null}
            {!editing ? (
              <SafetyActions
                type="answer"
                id={answer.id}
                subject={`the answer by ${author}`}
                flags={answer}
                onHidden={onChanged}
              />
            ) : null}
          </div>
          {error ? (
            <p role="alert" className="form-error">
              {error}
            </p>
          ) : null}
        </>
      )}

      {answer.replies.length > 0 ? (
        <ol className={styles.replies} aria-label={`Replies to the answer by ${author}`}>
          {answer.replies.map((reply) => (
            <li key={reply.id}>
              <ReplyItem reply={reply} onChanged={onChanged} />
            </li>
          ))}
        </ol>
      ) : null}

      {replying ? (
        <div className={styles.replyForm}>
          <TextEditForm
            id={`answer-${answer.id}-reply`}
            label="Your reply"
            initial=""
            minLength={REPLY_MIN_LENGTH}
            maxLength={REPLY_MAX_LENGTH}
            emptyMessage="Write a reply."
            submitLabel="Post reply"
            busyLabel="Posting…"
            onSubmit={(text) => postJson(`/api/answers/${answer.id}/replies`, { body: text })}
            onDone={() => {
              setReplying(false);
              onChanged("Your reply was posted.");
            }}
            onCancel={() => setReplying(false)}
          />
        </div>
      ) : null}
    </article>
  );
}
