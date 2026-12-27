import { Link } from "react-router";
import Avatar from "../components/Avatar.tsx";
import Icon from "../components/Icon.tsx";
import LoadProblem from "../components/LoadProblem.tsx";
import { pluralize } from "../format.ts";
import { useApiData } from "../hooks/useApiData.ts";
import { usePageTitle } from "../hooks/usePageTitle.ts";
import { contributorsPath, profilePath } from "../paths.ts";
import type { ContributorEntry, Leaderboard, LeaderboardPeriod } from "../types.ts";
import styles from "./Contributors.module.css";

const PERIODS: { period: LeaderboardPeriod; label: string }[] = [
  { period: "semester", label: "This semester" },
  { period: "all", label: "All time" },
];

/** A space that keeps a number with its word when the line wraps. */
const NBSP = "\u00a0";

/** "1 note · 2 answers · 3 upvotes": the parts that aren't zero. */
function breakdown(entry: ContributorEntry): string {
  const parts: [number, string, string][] = [
    [entry.notes, "note", "notes"],
    [entry.answers, "answer", "answers"],
    [entry.questions, "question", "questions"],
    [entry.replies, "reply", "replies"],
    [entry.upvotesReceived, "upvote", "upvotes"],
    [entry.acceptedAnswers, "accepted answer", "accepted answers"],
  ];
  return parts
    .filter((part) => part[0] > 0)
    .map((part) => pluralize(part[0], part[1], part[2]).replace(" ", NBSP))
    .join(`${NBSP}· `);
}

function Name({ entry }: { entry: ContributorEntry }) {
  return (
    <>
      <Link to={profilePath(entry.profileId)} className={styles.name}>
        {entry.name}
      </Link>
      {entry.isViewer ? <span className="muted"> (you)</span> : null}
    </>
  );
}

function Points({ points }: { points: number }) {
  return (
    <p className={styles.points}>
      {points}
      <span className={styles.pointsWord}> {points === 1 ? "point" : "points"}</span>
    </p>
  );
}

/** The top three, in rank order. */
function Podium({ entries }: { entries: ContributorEntry[] }) {
  return (
    <ol aria-label="Top three" className={styles.podium}>
      {entries.map((entry) => (
        <li key={entry.rank} className={styles.place}>
          <div
            className={`card ${styles.placeCard} ${entry.rank === 1 ? styles.first : ""} ${
              entry.isViewer ? styles.viewer : ""
            }`}
          >
            <p className={`${styles.rankBadge} ${entry.rank === 1 ? styles.rankFirst : ""}`}>
              {entry.rank === 1 ? (
                <Icon name="trophy-on-primary" size={16} />
              ) : (
                <span aria-hidden="true">#{entry.rank}</span>
              )}
              <span className="visually-hidden">Number {entry.rank}</span>
            </p>
            <Avatar profileId={entry.profileId} size={entry.rank === 1 ? 80 : 64} />
            <p className={styles.placeName}>
              <Name entry={entry} />
            </p>
            {entry.programName ? <p className={styles.program}>{entry.programName}</p> : null}
            <Points points={entry.points} />
            <p className={styles.breakdown}>{breakdown(entry)}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}

/** Everyone from number 4 down. */
function RankList({ entries }: { entries: ContributorEntry[] }) {
  return (
    <ol start={entries[0].rank} aria-label="Other contributors" className={`card ${styles.list}`}>
      {entries.map((entry) => (
        <li key={entry.rank} className={`${styles.row} ${entry.isViewer ? styles.viewer : ""}`}>
          <span className={styles.rank} aria-hidden="true">
            {entry.rank}
          </span>
          <span className={styles.rowAvatar}>
            <Avatar profileId={entry.profileId} size={40} />
          </span>
          <p className={styles.rowName}>
            <Name entry={entry} />
          </p>
          <p className={styles.rowDetails}>
            {[entry.programName ?? "", breakdown(entry)]
              .filter((part) => part !== "")
              .join(`${NBSP}· `)}
          </p>
          <div className={styles.rowPoints}>
            <Points points={entry.points} />
          </div>
        </li>
      ))}
    </ol>
  );
}

function ViewerSummary({ board }: { board: Leaderboard }) {
  const own = board.viewerEntry;
  return (
    <p className={`card ${styles.summary}`}>
      {own ? (
        <>
          You're{" "}
          <strong>
            #{own.rank} of {board.contributorCount}
          </strong>{" "}
          with <strong>{pluralize(own.points, "point")}</strong>.
        </>
      ) : (
        <>
          You don't have any points{board.period === "semester" ? " this semester" : ""} yet. Share
          a note or answer a question to join the list.
        </>
      )}
    </p>
  );
}

/** The points table, folded away in a <details> element (W3 41-42). */
function PointsHelp({ board }: { board: Leaderboard }) {
  const values = board.pointValues;
  const rows: [string, number][] = [
    ["Note shared", values.note],
    ["Answer posted", values.answer],
    ["Question asked", values.question],
    ["Reply posted", values.reply],
    ["Upvote received", values.upvote],
    ["Answer accepted by the asker", values.acceptedAnswer],
  ];
  return (
    <details className={`card ${styles.help}`}>
      <summary>How points work</summary>
      <table className={styles.helpTable}>
        <tbody>
          {rows.map((row) => (
            <tr key={row[0]}>
              <td>{row[0]}</td>
              <td className={styles.helpPoints}>{pluralize(row[1], "point")}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="muted">
        Only visible posts count: removed posts drop out. On a tie, whoever reached the score first
        ranks higher.
      </p>
    </details>
  );
}

/** Top Contributors (/contributors and /contributors/all, D-39). */
export default function Contributors({ period }: { period: LeaderboardPeriod }) {
  usePageTitle("Top Contributors");
  const { state, reload } = useApiData<Leaderboard>(
    period === "all" ? "/api/contributors?period=all" : "/api/contributors",
    true,
  );

  return (
    <>
      <h1 className="page-title">Top Contributors</h1>
      <p className="page-description">
        The students who help others most: shared notes, answers, and the upvotes they earn.
      </p>

      <div className={styles.bar}>
        <nav aria-label="Time period" className={styles.periods}>
          {PERIODS.map((item) => (
            <Link
              key={item.period}
              to={contributorsPath(item.period)}
              aria-current={item.period === period ? "page" : undefined}
              className={
                item.period === period ? `${styles.period} ${styles.periodCurrent}` : styles.period
              }
            >
              {item.label}
            </Link>
          ))}
        </nav>
        {state.status === "success" ? (
          <p className={styles.scope}>
            {period === "all" ? "All time" : (state.data.periodLabel ?? "This semester")} ·{" "}
            {pluralize(state.data.contributorCount, "contributor")}
          </p>
        ) : null}
      </div>

      {state.status === "loading" ? <p className="loading">Loading…</p> : null}
      {state.status === "error" ? (
        <LoadProblem error={state.error} httpStatus={state.httpStatus} onRetry={reload} />
      ) : null}
      {state.status === "success" ? <Board board={state.data} /> : null}
    </>
  );
}

function Board({ board }: { board: Leaderboard }) {
  if (board.entries.length === 0) {
    return (
      <div className="empty-state">
        <h2>
          {board.period === "semester"
            ? "No contributions this semester yet"
            : "No contributions yet"}
        </h2>
        <p>Share a note or answer a question, and you could be the first name here.</p>
        <Link to="/courses" className="button button-outline">
          Browse courses
        </Link>
      </div>
    );
  }
  const rest = board.entries.slice(3);
  return (
    <>
      <ViewerSummary board={board} />
      <Podium entries={board.entries.slice(0, 3)} />
      {rest.length > 0 ? <RankList entries={rest} /> : null}
      <PointsHelp board={board} />
    </>
  );
}
