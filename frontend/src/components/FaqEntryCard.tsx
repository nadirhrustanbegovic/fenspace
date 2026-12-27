import { useState } from "react";
import { Link } from "react-router";
import { pluralize } from "../format.ts";
import { questionPath } from "../paths.ts";
import type { AnswerView, FaqEntry } from "../types.ts";
import Icon from "./Icon.tsx";
import Lines from "./Lines.tsx";
import PersonName from "./PersonName.tsx";
import PostMeta from "./PostMeta.tsx";
import SafetyActions from "./SafetyActions.tsx";
import VoteButton from "./VoteButton.tsx";
import styles from "./FaqEntryCard.module.css";

function FaqAnswer({
  answer,
  entryTitle,
  page,
  onHidden,
}: {
  answer: AnswerView;
  entryTitle: string;
  page: string;
  onHidden: (notice: string) => void;
}) {
  const author = answer.authorName ?? "a student";
  return (
    <div className={styles.answer}>
      {answer.isTopVoted || answer.isOwn ? (
        <p className={styles.badges}>
          {answer.isTopVoted ? <span className="badge">Top answer</span> : null}
          {answer.isOwn ? <span className="badge badge-outline">Your answer</span> : null}
        </p>
      ) : null}
      <p className={styles.body}>
        <Lines text={answer.body ?? ""} />
      </p>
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
          subject={`the answer by ${author} to “${entryTitle}”`}
          target="answer"
          voteCount={answer.voteCount}
          voted={answer.viewerHasVoted}
          canVote={answer.canVote}
          isOwn={answer.isOwn}
        />
        {answer.replyCount > 0 ? (
          <Link to={page} className={styles.replies}>
            {pluralize(answer.replyCount, "reply", "replies")}
          </Link>
        ) : null}
        <SafetyActions
          type="answer"
          id={answer.id}
          subject={`the answer by ${author} to “${entryTitle}”`}
          flags={answer}
          onHidden={onHidden}
        />
      </div>
    </div>
  );
}

/**
 * One FAQ entry: the question, its most upvoted answer and, on request, the others
 * (brief §6B). Answering and replies happen on the question's own page. Students can report
 * answers and moderators hide them; the entries themselves are written by moderators.
 */
export default function FaqEntryCard({
  entry,
  onChanged,
}: {
  entry: FaqEntry;
  onChanged: (notice: string) => void;
}) {
  const [showAll, setShowAll] = useState(false);
  const headingId = `faq-${entry.id}`;
  const others = entry.answers.slice(1);
  const page = questionPath(entry.id);

  return (
    <article aria-labelledby={headingId} className={`card ${styles.entry}`}>
      <h3 id={headingId} className={styles.title}>
        <Link to={page}>{entry.title}</Link>
      </h3>
      {entry.details ? (
        <p className={styles.details}>
          <Lines text={entry.details} />
        </p>
      ) : null}
      {entry.askedBy !== null ? (
        <p className={styles.asked}>
          Asked by <PersonName name={entry.askedBy} profileId={entry.askedByProfileId} />
        </p>
      ) : null}

      {entry.answers.length === 0 ? (
        <p className={styles.empty}>No answers yet. Know the answer? Be the first to share it.</p>
      ) : (
        <>
          <FaqAnswer
            answer={entry.answers[0]}
            entryTitle={entry.title}
            page={page}
            onHidden={onChanged}
          />
          {showAll
            ? others.map((answer) => (
                <FaqAnswer
                  key={answer.id}
                  answer={answer}
                  entryTitle={entry.title}
                  page={page}
                  onHidden={onChanged}
                />
              ))
            : null}
        </>
      )}

      <div className={`button-row ${styles.footer}`}>
        {others.length > 0 ? (
          <button
            type="button"
            className="button button-ghost button-small"
            aria-expanded={showAll}
            onClick={() => setShowAll(!showAll)}
          >
            {showAll
              ? "Show only the top answer"
              : `Show ${pluralize(others.length, "other answer")}`}
          </button>
        ) : null}
        {entry.canAnswer ? (
          <Link to={`${page}#your-answer`} className="button button-outline button-small">
            <Icon name="message-circle-plus" size={16} /> Add an answer
            <span className="visually-hidden"> to “{entry.title}”</span>
          </Link>
        ) : null}
        <Link to={page} className="button button-ghost button-small">
          Open discussion
          <span className="visually-hidden"> of “{entry.title}”</span>
        </Link>
      </div>
      {entry.locked ? <p className={styles.locked}>Locked: no new answers.</p> : null}
    </article>
  );
}
