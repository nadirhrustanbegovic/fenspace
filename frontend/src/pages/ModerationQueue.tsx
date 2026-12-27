import { useState } from "react";
import { Link } from "react-router";
import AdminBack from "../components/AdminBack.tsx";
import Icon from "../components/Icon.tsx";
import Lines from "../components/Lines.tsx";
import LoadProblem from "../components/LoadProblem.tsx";
import ModerationAction, { moderate } from "../components/ModerationAction.tsx";
import PersonName from "../components/PersonName.tsx";
import { formatDate, pluralize } from "../format.ts";
import { useApiData } from "../hooks/useApiData.ts";
import { usePageTitle } from "../hooks/usePageTitle.ts";
import { moderationPath, targetPath, type ModerationTab } from "../paths.ts";
import type {
  ClosedReport,
  ContentPreview,
  HiddenQueueItem,
  ModerationQueue as Queue,
  OpenQueueItem,
} from "../types.ts";
import styles from "./Admin.module.css";

/** What the post is and where to see it. Notes link to their file, also while hidden. */
function Preview({ preview, headingId }: { preview: ContentPreview; headingId: string }) {
  return (
    <>
      <p className={styles.kicker}>
        <span className="badge badge-outline">{preview.typeLabel}</span> {preview.courseCode}
        {preview.locked ? " · Locked discussion" : ""}
      </p>
      <h2 id={headingId} className={styles.itemTitle}>
        {preview.title}
      </h2>
      {preview.text !== null ? (
        <p className={styles.excerpt}>
          <Lines text={preview.text} />
        </p>
      ) : null}
      <p className={styles.meta}>
        by <PersonName name={preview.authorName} profileId={preview.authorProfileId} />
      </p>
      {preview.location !== null || preview.fileUrl !== null ? (
        <p className={`button-row ${styles.links}`}>
          {preview.location !== null ? (
            <Link to={targetPath(preview.location)} className="button button-outline button-small">
              <Icon name="eye" size={16} /> Open the post
              <span className="visually-hidden"> “{preview.title}”</span>
            </Link>
          ) : null}
          {preview.fileUrl !== null ? (
            <a
              href={preview.fileUrl}
              target="_blank"
              rel="noopener"
              className="button button-ghost button-small"
            >
              <Icon name="file-text" size={16} /> Open the PDF
              <span className="visually-hidden"> (opens in a new tab)</span>
            </a>
          ) : null}
        </p>
      ) : null}
    </>
  );
}

function OpenItem({ item, onDone }: { item: OpenQueueItem; onDone: (notice: string) => void }) {
  const preview = item.preview;
  const headingId = `queue-${item.key.replace(":", "-")}`;
  return (
    <article aria-labelledby={headingId} className="card">
      <Preview preview={preview} headingId={headingId} />
      <h3 className={styles.subheading}>{pluralize(item.reports.length, "report")}</h3>
      <ul className={styles.reports}>
        {item.reports.map((report) => (
          <li key={report.id}>
            <strong>{report.reasonLabel}</strong>
            {report.details !== null ? <> · {report.details}</> : null}{" "}
            <span className="muted">· {formatDate(report.createdAt)}</span>
          </li>
        ))}
      </ul>
      <div className={`button-row ${styles.actions}`}>
        <ModerationAction
          id={`${headingId}-hide`}
          label="Hide post"
          subject={` “${preview.title}”`}
          icon="eye-off"
          reasonLabel="Why are you hiding this post?"
          hint="The author sees this reason on their profile. The reports are closed as resolved."
          submitLabel="Hide post"
          busyLabel="Hiding…"
          danger
          onSubmit={(reason) => moderate(preview.type, preview.id, "hide", reason)}
          onDone={() => onDone(`“${preview.title}” was hidden and its reports were closed.`)}
        />
        <ModerationAction
          id={`${headingId}-dismiss`}
          label="Dismiss reports"
          subject={` on “${preview.title}”`}
          icon="check"
          reasonLabel="Why can the post stay?"
          hint="The post stays as it is. Students can report it again later."
          submitLabel="Dismiss reports"
          busyLabel="Dismissing…"
          onSubmit={(reason) => moderate(preview.type, preview.id, "dismiss", reason)}
          onDone={() => onDone(`The reports on “${preview.title}” were dismissed.`)}
        />
      </div>
    </article>
  );
}

function HiddenItem({ item, onDone }: { item: HiddenQueueItem; onDone: (notice: string) => void }) {
  const preview = item.preview;
  const headingId = `hidden-${item.key.replace(":", "-")}`;
  return (
    <article aria-labelledby={headingId} className="card">
      <Preview preview={preview} headingId={headingId} />
      <p className={styles.decision}>
        Hidden on {formatDate(item.hiddenAt)}
        {item.hiddenByName !== null ? ` by ${item.hiddenByName}` : ""}.{" "}
        {item.reason !== null ? <>Reason: {item.reason}</> : null}
      </p>
      <div className={`button-row ${styles.actions}`}>
        <ModerationAction
          id={`${headingId}-restore`}
          label="Restore"
          subject={` “${preview.title}”`}
          icon="rotate-ccw"
          reasonLabel="Why are you restoring this post?"
          hint="The post is shown again where it was, and leaves the author's hidden list."
          submitLabel="Restore post"
          busyLabel="Restoring…"
          onSubmit={(reason) => moderate(preview.type, preview.id, "restore", reason)}
          onDone={() => onDone(`“${preview.title}” was restored.`)}
        />
      </div>
    </article>
  );
}

function ClosedRow({ report }: { report: ClosedReport }) {
  const what =
    report.preview === null
      ? "A post that no longer exists"
      : `${report.preview.typeLabel} in ${report.preview.courseCode}: “${report.preview.title}”`;
  return (
    <li>
      <p>
        <strong>{report.status === "resolved" ? "Post hidden" : "Dismissed"}</strong> · {what}
      </p>
      <p className={styles.detailText}>
        Reported as “{report.reasonLabel}”{report.details !== null ? `: ${report.details}` : ""}
      </p>
      <p className={styles.detailText}>
        {report.resolvedAt !== null ? `Closed on ${formatDate(report.resolvedAt)}` : "Closed"}
        {report.resolvedByName !== null ? ` by ${report.resolvedByName}` : ""}
      </p>
    </li>
  );
}

const TABS: { id: ModerationTab; label: string }[] = [
  { id: "open", label: "Open reports" },
  { id: "hidden", label: "Hidden posts" },
  { id: "closed", label: "Closed reports" },
];

/**
 * The moderation queue (/admin/moderation, /hidden and /closed). Reports are grouped by
 * post and never name the reporter. Every decision needs a reason (D-51).
 */
export default function ModerationQueue({ tab }: { tab: ModerationTab }) {
  usePageTitle("Moderation queue");
  const { state, reload } = useApiData<Queue>("/api/moderation");
  const [notice, setNotice] = useState<string | null>(null);

  if (state.status === "loading") {
    return <p className="loading">Loading…</p>;
  }
  if (state.status === "error") {
    return <LoadProblem error={state.error} httpStatus={state.httpStatus} onRetry={reload} />;
  }
  const queue = state.data;
  const counts: Record<ModerationTab, number | null> = {
    open: queue.openReportCount,
    hidden: queue.hiddenCount,
    closed: null,
  };

  function done(message: string) {
    setNotice(message);
    reload();
  }

  return (
    <>
      <AdminBack />
      <h1 className="page-title">Moderation queue</h1>
      <p className="page-description">
        Reports from students, grouped by post. Reporters stay anonymous. Authors see the reason for
        a hidden post on their profile.
      </p>

      <nav aria-label="Moderation queue" className={styles.tabs}>
        <ul className={styles.tabList}>
          {TABS.map((item) => (
            <li key={item.id}>
              <Link
                to={moderationPath(item.id)}
                aria-current={item.id === tab ? "page" : undefined}
                className={item.id === tab ? `${styles.tab} ${styles.currentTab}` : styles.tab}
                onClick={() => setNotice(null)}
              >
                {item.label}
                {counts[item.id] !== null ? ` (${counts[item.id]})` : ""}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      {notice !== null ? (
        <div className="alert alert-success" role="status">
          <Icon name="check" size={18} /> {notice}
        </div>
      ) : null}

      {tab === "open" ? (
        queue.open.length === 0 ? (
          <div className="empty-state">
            <h2>No open reports</h2>
            <p>When students report a post, it shows up here.</p>
          </div>
        ) : (
          <ol className={styles.list}>
            {queue.open.map((item) => (
              <li key={item.key}>
                <OpenItem item={item} onDone={done} />
              </li>
            ))}
          </ol>
        )
      ) : null}

      {tab === "hidden" ? (
        queue.hidden.length === 0 ? (
          <div className="empty-state">
            <h2>No hidden posts</h2>
            <p>Posts that a moderator hides show up here, so they can be restored.</p>
          </div>
        ) : (
          <ol className={styles.list}>
            {queue.hidden.map((item) => (
              <li key={item.key}>
                <HiddenItem item={item} onDone={done} />
              </li>
            ))}
          </ol>
        )
      ) : null}

      {tab === "closed" ? (
        queue.closed.length === 0 ? (
          <div className="empty-state">
            <h2>No closed reports yet</h2>
            <p>Reports that were resolved or dismissed are listed here.</p>
          </div>
        ) : (
          <section aria-label="Closed reports" className={`card ${styles.rowsCard}`}>
            <ul className={styles.rows}>
              {queue.closed.map((report) => (
                <ClosedRow key={report.id} report={report} />
              ))}
            </ul>
          </section>
        )
      ) : null}
    </>
  );
}
