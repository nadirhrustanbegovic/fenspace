import type { ReactNode } from "react";
import { Link } from "react-router";
import { formatDate } from "../format.ts";
import { yearOfStudyLabel } from "../labels.ts";
import { targetPath } from "../paths.ts";
import type { ProfileItem, ProfileView } from "../types.ts";
import Avatar from "./Avatar.tsx";
import styles from "./ProfileContent.module.css";

/** The avatar, name, program and year, and the points, at the top of a profile. */
export function ProfileSummary({
  profile,
  heading,
  children,
}: {
  profile: ProfileView;
  /** The page's h1 when the name is the title (public profiles); otherwise a paragraph. */
  heading: boolean;
  children?: ReactNode;
}) {
  const standing = profile.standing;
  const details = [
    profile.programName ?? "Program not listed",
    yearOfStudyLabel(profile.yearOfStudy),
  ]
    .filter((part) => part !== null)
    .join(" · ");
  const stats: { label: string; value: string }[] = [
    { label: "Points, all time", value: String(standing.allTime ? standing.allTime.points : 0) },
    {
      label: standing.semester?.periodLabel
        ? `Rank in ${standing.semester.periodLabel}`
        : "Rank this semester",
      value: standing.semester ? `#${standing.semester.rank}` : "–",
    },
    { label: "Notes shared", value: String(standing.totals.notes) },
    { label: "Answers", value: String(standing.totals.answers) },
    { label: "Upvotes received", value: String(standing.totals.upvotesReceived) },
    { label: "Accepted answers", value: String(standing.totals.acceptedAnswers) },
  ];

  return (
    <section aria-label="Profile summary" className={`card ${styles.summary}`}>
      <div className={styles.identity}>
        <span className={styles.avatar}>
          <Avatar profileId={profile.profileId} size={72} />
        </span>
        {heading ? (
          <h1 className={styles.name}>{profile.displayName}</h1>
        ) : (
          <p className={styles.name}>{profile.displayName}</p>
        )}
        <p className={styles.details}>{details}</p>
        {children}
      </div>
      <ul aria-label="Contributions" className={styles.stats}>
        {stats.map((stat) => (
          <li key={stat.label} className={styles.stat}>
            <p className={styles.statValue}>{stat.value}</p>
            <p className={styles.statLabel}>{stat.label}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

function ItemList({
  id,
  title,
  items,
  empty,
}: {
  id: string;
  title: string;
  items: ProfileItem[];
  empty: string;
}) {
  return (
    <section aria-labelledby={id} className={styles.section}>
      <h2 id={id}>{title}</h2>
      {items.length === 0 ? (
        <p className="muted">{empty}</p>
      ) : (
        <ul className={`card ${styles.items}`}>
          {items.map((item) => (
            <li key={item.id} className={styles.item}>
              <Link to={targetPath(item.target)} className={styles.itemTitle}>
                {item.title}
              </Link>
              {item.excerpt ? <p className={styles.excerpt}>{item.excerpt}</p> : null}
              <p className={styles.itemMeta}>
                {item.courseCode} ·{" "}
                <time dateTime={item.createdAt}>{formatDate(item.createdAt)}</time>
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** The student's newest notes, questions and answers. */
export function ProfileLists({ profile }: { profile: ProfileView }) {
  const who = profile.isViewer ? "You haven't" : `${profile.displayName} hasn't`;
  return (
    <>
      <ItemList
        id="profile-notes"
        title="Notes"
        items={profile.notes}
        empty={`${who} shared any notes yet.`}
      />
      <ItemList
        id="profile-questions"
        title="Questions"
        items={profile.questions}
        empty={`${who} asked any questions yet.`}
      />
      <ItemList
        id="profile-answers"
        title="Answers"
        items={profile.answers}
        empty={`${who} answered any questions yet.`}
      />
    </>
  );
}
