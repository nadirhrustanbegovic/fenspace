import { Link } from "react-router";
import { pluralize } from "../format.ts";
import { noteFileUrl, uploadPath, weekPath } from "../paths.ts";
import type { WeekOverview } from "../types.ts";
import Icon from "./Icon.tsx";
import NoteMeta from "./NoteMeta.tsx";
import VoteButton from "./VoteButton.tsx";
import styles from "./WeekCard.module.css";

/** One teaching week: its top-voted note (or an invitation to upload) and a link to all notes. */
export default function WeekCard({
  week,
  courseId,
  offeringId,
}: {
  week: WeekOverview;
  courseId: number;
  offeringId: number;
}) {
  const headingId = `week-${week.weekNumber}-title`;
  const top = week.topNote;

  return (
    <article aria-labelledby={headingId} className={`card ${styles.week}`}>
      <h2 id={headingId} className={styles.title}>
        Week {week.weekNumber}
      </h2>

      {top ? (
        <div className={styles.top}>
          <p className={styles.label}>Top note</p>
          <a href={noteFileUrl(top.id)} target="_blank" rel="noopener" className={styles.link}>
            <Icon name="file-text" size={16} className={styles.linkIcon} />
            {top.title}
            <span className="visually-hidden"> (opens the PDF in a new tab)</span>
          </a>
          <NoteMeta note={top} />
          <div className={styles.vote}>
            <VoteButton
              voteUrl={`/api/notes/${top.id}/vote`}
              subject={`“${top.title}”`}
              voteCount={top.voteCount}
              voted={top.viewerHasVoted}
              canVote={top.canVote}
              isOwn={top.isOwn}
            />
          </div>
        </div>
      ) : (
        <div className={styles.empty}>
          <p>No notes for this week yet.</p>
          <Link
            to={uploadPath(courseId, offeringId, week.weekNumber)}
            className="button button-outline button-small"
          >
            <Icon name="upload" size={16} /> Upload notes
            <span className="visually-hidden"> for week {week.weekNumber}</span>
          </Link>
        </div>
      )}

      {week.submissionCount > 0 ? (
        <Link to={weekPath(courseId, offeringId, week.weekNumber)} className={styles.viewAll}>
          View all {pluralize(week.submissionCount, "submission")}
          <span className="visually-hidden"> for week {week.weekNumber}</span>{" "}
          <Icon name="arrow-right-accent" size={16} />
        </Link>
      ) : null}
    </article>
  );
}
