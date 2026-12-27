import { useNavigate, useParams } from "react-router";
import AdminBack from "../components/AdminBack.tsx";
import LoadProblem from "../components/LoadProblem.tsx";
import Pagination from "../components/Pagination.tsx";
import { formatDateTime, pluralize } from "../format.ts";
import { useApiData } from "../hooks/useApiData.ts";
import { usePageTitle } from "../hooks/usePageTitle.ts";
import { auditPath } from "../paths.ts";
import type { AuditPage } from "../types.ts";
import styles from "./Admin.module.css";

/**
 * The audit log (/admin/audit and /admin/audit/:page): every moderator and admin action,
 * newest first, with who did it, what it was about and why. Entries can't be changed.
 */
export default function AdminAudit() {
  const params = useParams();
  const navigate = useNavigate();
  const requested = Number(params.page ?? "1");
  const page = Number.isInteger(requested) && requested > 0 ? requested : 1;
  usePageTitle(page > 1 ? `Audit log, page ${page}` : "Audit log");
  const { state, reload } = useApiData<AuditPage>(`/api/admin/audit?page=${page}`, true);

  return (
    <>
      <AdminBack />
      <h1 className="page-title">Audit log</h1>
      <p className="page-description">
        Every moderator and admin action, newest first. Entries can't be edited or removed.
      </p>
      {state.status === "loading" ? <p className="loading">Loading…</p> : null}
      {state.status === "error" ? (
        <LoadProblem error={state.error} httpStatus={state.httpStatus} onRetry={reload} />
      ) : null}
      {state.status === "success" ? (
        <>
          <p className={styles.count}>{pluralize(state.data.total, "entry", "entries")}</p>
          {state.data.entries.length === 0 ? (
            <div className="empty-state">
              <h2>Nothing recorded yet</h2>
              <p>Hiding posts, changing roles and editing the catalog are recorded here.</p>
            </div>
          ) : (
            <section aria-label="Audit log entries" className={`card ${styles.rowsCard}`}>
              <ol className={styles.rows}>
                {state.data.entries.map((entry) => (
                  <li key={entry.id}>
                    <p>
                      <strong>{entry.actionLabel}</strong> · {entry.targetLabel}
                    </p>
                    {entry.reason !== null ? <p>Reason: {entry.reason}</p> : null}
                    {entry.details !== null ? (
                      <p className={styles.detailText}>{entry.details}</p>
                    ) : null}
                    <p className={styles.detailText}>
                      {entry.actorName} ·{" "}
                      <time dateTime={entry.createdAt}>{formatDateTime(entry.createdAt)}</time>
                    </p>
                  </li>
                ))}
              </ol>
            </section>
          )}
          <Pagination
            page={state.data.page}
            pageCount={state.data.pageCount}
            onChange={(next) => navigate(auditPath(next))}
          />
        </>
      ) : null}
    </>
  );
}
