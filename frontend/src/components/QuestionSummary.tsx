import { Link } from "react-router";
import { pluralize } from "../format.ts";
import { questionPath } from "../paths.ts";
import type { DiscussionSummary } from "../types.ts";
import Icon from "./Icon.tsx";
import PostMeta from "./PostMeta.tsx";
import styles from "./QuestionSummary.module.css";

/** One question in the discussion list: title, start of the text, author, votes, answers. */
export default function QuestionSummary({ item }: { item: DiscussionSummary }) {
  const headingId = `question-${item.id}`;
  return (
    <article aria-labelledby={headingId} className={`card ${styles.item}`}>
      {item.resolved || item.locked ? (
        <p className={styles.badges}>
          {item.resolved ? <span className="badge">Resolved</span> : null}
          {item.locked ? <span className="badge badge-outline">Locked</span> : null}
        </p>
      ) : null}
      <h3 id={headingId} className={styles.title}>
        <Link to={questionPath(item.id)}>{item.title}</Link>
      </h3>
      {item.excerpt !== null ? <p className={styles.excerpt}>{item.excerpt}</p> : null}
      <PostMeta
        authorName={item.authorName}
        authorProfileId={item.authorProfileId}
        createdAt={item.createdAt}
        periodLabel={item.periodLabel}
      />
      <p className={styles.counts}>
        <span>
          <Icon name="arrow-big-up" size={16} /> {pluralize(item.voteCount, "vote")}
        </span>
        <span>
          <Icon name="message-square" size={16} /> {pluralize(item.answerCount, "answer")}
        </span>
      </p>
    </article>
  );
}
