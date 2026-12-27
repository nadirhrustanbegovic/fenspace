import { Link } from "react-router";
import { formatDate } from "../format.ts";
import { profilePath, targetPath } from "../paths.ts";
import type { ActivityItem, ActivityKind } from "../types.ts";
import Avatar from "./Avatar.tsx";
import styles from "./ActivityList.module.css";

const VERBS: Record<ActivityKind, string> = {
  note: "shared",
  question: "asked",
  answer: "answered",
  answer_to_question: "answered your question",
  reply_to_answer: "replied to your answer on",
  answer_accepted: "accepted your answer to",
};

/**
 * Lines such as "Lena Sample shared “Week 3 summary” · CSX101 · 23 Dec 2026". Each links to the
 * note or question; "New" marks what arrived since the last visit to Home.
 */
export default function ActivityList({ items, label }: { items: ActivityItem[]; label: string }) {
  return (
    <ul aria-label={label} className={`card ${styles.list}`}>
      {items.map((item) => (
        <li key={item.key} className={styles.item}>
          <span className={styles.avatar}>
            <Avatar profileId={item.actorProfileId} size={32} />
          </span>
          <p className={styles.line}>
            {item.actorProfileId === null ? (
              <span className={styles.actor}>{item.actorName}</span>
            ) : (
              <Link to={profilePath(item.actorProfileId)} className={styles.actor}>
                {item.actorName}
              </Link>
            )}{" "}
            <span className="muted">{VERBS[item.kind]}</span>{" "}
            <Link to={targetPath(item.target)} className={styles.subject}>
              “{item.subject}”
            </Link>
          </p>
          <p className={styles.meta}>
            {item.courseCode} · <time dateTime={item.at}>{formatDate(item.at)}</time>
            {item.isNew ? <span className={`badge ${styles.new}`}>New</span> : null}
          </p>
        </li>
      ))}
    </ul>
  );
}
