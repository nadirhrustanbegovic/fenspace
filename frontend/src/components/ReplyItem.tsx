import { useState } from "react";
import { sendJson } from "../api.ts";
import { REPLY_MAX_LENGTH, REPLY_MIN_LENGTH } from "../qaLimits.ts";
import type { ReplyView } from "../types.ts";
import Icon from "./Icon.tsx";
import Lines from "./Lines.tsx";
import PostMeta from "./PostMeta.tsx";
import SafetyActions from "./SafetyActions.tsx";
import TextEditForm from "./TextEditForm.tsx";
import VoteButton from "./VoteButton.tsx";
import styles from "./ReplyItem.module.css";

/** A reply to an answer. Its author can edit or remove it; others can report it. */
export default function ReplyItem({
  reply,
  onChanged,
}: {
  reply: ReplyView;
  onChanged: (notice: string | null) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function remove() {
    if (!window.confirm("Remove your reply? This can't be undone.")) {
      return;
    }
    setRemoving(true);
    setError(null);
    const result = await sendJson<{ status: string }>("DELETE", `/api/replies/${reply.id}`);
    setRemoving(false);
    if (result.ok) {
      onChanged("Your reply was removed.");
    } else {
      setError(result.error);
    }
  }

  return (
    <div className={styles.reply}>
      {editing ? (
        <TextEditForm
          id={`reply-${reply.id}-edit`}
          label="Edit your reply"
          initial={reply.body}
          minLength={REPLY_MIN_LENGTH}
          maxLength={REPLY_MAX_LENGTH}
          emptyMessage="Write a reply."
          submitLabel="Save reply"
          busyLabel="Saving…"
          onSubmit={(text) => sendJson("PATCH", `/api/replies/${reply.id}`, { body: text })}
          onDone={() => {
            setEditing(false);
            onChanged(null);
          }}
          onCancel={() => setEditing(false)}
        />
      ) : (
        <p className={styles.body}>
          <Lines text={reply.body} />
        </p>
      )}
      <PostMeta
        authorName={reply.authorName}
        authorProfileId={reply.authorProfileId}
        createdAt={reply.createdAt}
        edited={reply.edited}
      />
      <div className={`button-row ${styles.actions}`}>
        <VoteButton
          key={`${reply.id}-${reply.voteCount}-${reply.viewerHasVoted}`}
          voteUrl={`/api/replies/${reply.id}/vote`}
          subject={`the reply by ${reply.authorName}`}
          target="reply"
          voteCount={reply.voteCount}
          voted={reply.viewerHasVoted}
          canVote={reply.canVote}
          isOwn={reply.isOwn}
        />
        {reply.isOwn && !editing ? (
          <>
            <button
              type="button"
              className="button button-ghost button-small"
              onClick={() => setEditing(true)}
            >
              <Icon name="pencil" size={16} /> Edit
              <span className="visually-hidden"> your reply</span>
            </button>
            <button
              type="button"
              className="button button-danger button-small"
              disabled={removing}
              onClick={remove}
            >
              <Icon name="trash-2" size={16} /> {removing ? "Removing…" : "Remove"}
              <span className="visually-hidden"> your reply</span>
            </button>
          </>
        ) : null}
        {!editing ? (
          <SafetyActions
            type="reply"
            id={reply.id}
            subject={`the reply by ${reply.authorName}`}
            flags={reply}
            onHidden={onChanged}
          />
        ) : null}
      </div>
      {error ? (
        <p role="alert" className="form-error">
          {error}
        </p>
      ) : null}
    </div>
  );
}
