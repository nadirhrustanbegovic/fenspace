import { useState } from "react";
import { sendJson } from "../api.ts";
import { pluralize } from "../format.ts";
import Icon from "./Icon.tsx";
import styles from "./VoteButton.module.css";

export type VoteTarget = "note" | "question" | "answer" | "reply";

const PLURALS: Record<VoteTarget, string> = {
  note: "notes",
  question: "questions",
  answer: "answers",
  reply: "replies",
};

type VoteButtonProps = {
  /** PUT address of the vote, such as /api/notes/12/vote. */
  voteUrl: string;
  /** What is voted on, for screen readers: `“Week 3 summary”`. */
  subject: string;
  /** What kind of content it is, for "You can't vote for your own notes". */
  target?: VoteTarget;
  voteCount: number;
  voted: boolean;
  canVote: boolean;
  isOwn: boolean;
};

/**
 * Upvote toggle. The count always comes from the server's answer; the browser never sends a
 * count. Students can't vote for their own content, so they only see the number.
 */
export default function VoteButton({
  voteUrl,
  subject,
  target = "note",
  voteCount,
  voted,
  canVote,
  isOwn,
}: VoteButtonProps) {
  const [count, setCount] = useState(voteCount);
  const [isVoted, setIsVoted] = useState(voted);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!canVote) {
    return (
      <span
        className={styles.count}
        title={isOwn ? `You can't vote for your own ${PLURALS[target]}` : undefined}
      >
        <Icon name="arrow-big-up" size={16} /> {count}
        <span className="visually-hidden">
          {count === 1 ? " vote" : " votes"}
          {isOwn ? ` (your ${target})` : ""}
        </span>
      </span>
    );
  }

  async function toggle() {
    setSending(true);
    setError(null);
    const result = await sendJson<{ voteCount: number; voted: boolean }>("PUT", voteUrl, {
      voted: !isVoted,
    });
    setSending(false);
    if (result.ok) {
      setCount(result.data.voteCount);
      setIsVoted(result.data.voted);
    } else {
      setError(result.error);
    }
  }

  return (
    <span className={styles.wrapper}>
      <button
        type="button"
        className={`button button-outline button-small ${isVoted ? styles.voted : ""}`}
        aria-pressed={isVoted}
        aria-label={`Upvote ${subject}, ${pluralize(count, "vote")}`}
        disabled={sending}
        onClick={toggle}
      >
        <Icon name={isVoted ? "arrow-big-up-voted" : "arrow-big-up"} size={16} /> {count}
      </button>
      {error ? (
        <span role="alert" className={styles.error}>
          {error}
        </span>
      ) : null}
    </span>
  );
}
