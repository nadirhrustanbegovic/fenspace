import { useState } from "react";
import { sendJson } from "../api.ts";
import Icon from "./Icon.tsx";
import styles from "./FollowButton.module.css";

/**
 * Follow toggle for a course (D-40). Students follow the courses they're taking; Home shows
 * those courses and what's new in them. The state always comes from the server's answer.
 */
export default function FollowButton({
  courseId,
  courseName,
  following,
  onChange,
}: {
  courseId: number;
  /** "CSX101 Introduction to Programming", for screen readers. */
  courseName: string;
  following: boolean;
  onChange?: (following: boolean) => void;
}) {
  const [isFollowing, setIsFollowing] = useState(following);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function toggle() {
    setSending(true);
    setError(null);
    const result = await sendJson<{ following: boolean }>(
      "PUT",
      `/api/courses/${courseId}/follow`,
      { following: !isFollowing },
    );
    setSending(false);
    if (result.ok) {
      setIsFollowing(result.data.following);
      if (onChange) {
        onChange(result.data.following);
      }
    } else {
      setError(result.error);
    }
  }

  return (
    <span className={styles.wrapper}>
      <button
        type="button"
        className={`button button-outline button-small ${isFollowing ? styles.following : ""}`}
        aria-pressed={isFollowing}
        disabled={sending}
        onClick={toggle}
      >
        <Icon name={isFollowing ? "bookmark-check" : "bookmark-plus"} size={16} />{" "}
        {isFollowing ? "Following" : "Follow"}
        <span className="visually-hidden"> {courseName}</span>
      </button>
      {error ? (
        <span role="alert" className={styles.error}>
          {error}
        </span>
      ) : null}
    </span>
  );
}
