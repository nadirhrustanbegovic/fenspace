import { Link } from "react-router";
import Icon from "../components/Icon.tsx";
import LoadProblem from "../components/LoadProblem.tsx";
import { pluralize } from "../format.ts";
import { useApiData } from "../hooks/useApiData.ts";
import { usePageTitle } from "../hooks/usePageTitle.ts";
import type { AdminSummary } from "../types.ts";
import styles from "./Admin.module.css";

type Area = {
  key: "moderation" | "faq" | "users" | "catalog" | "audit";
  to: string;
  icon: string;
  title: string;
  description: string;
};

const AREAS: Area[] = [
  {
    key: "moderation",
    to: "/admin/moderation",
    icon: "shield-check",
    title: "Moderation queue",
    description: "Reports from students, hidden posts and past decisions.",
  },
  {
    key: "faq",
    to: "/courses",
    icon: "list-plus",
    title: "Curated FAQs",
    description: "Add FAQ entries and move good questions into them on each course's Q&A page.",
  },
  {
    key: "users",
    to: "/admin/users",
    icon: "users",
    title: "Users and roles",
    description: "Find accounts, make moderators, suspend accounts and correct display names.",
  },
  {
    key: "catalog",
    to: "/admin/catalog",
    icon: "calendar-days",
    title: "Course catalog",
    description: "Semester dates and weeks, course semesters, professors and course overviews.",
  },
  {
    key: "audit",
    to: "/admin/audit",
    icon: "scroll-text",
    title: "Audit log",
    description: "Every moderator and admin action, with who did it and why.",
  },
];

/**
 * The start page for moderators and admins (/admin). It shows the areas the viewer's role
 * allows; each page and API route checks the role again on the server.
 */
export default function AdminHome() {
  const { state, reload } = useApiData<AdminSummary>("/api/admin/summary");
  const isAdmin = state.status === "success" && state.data.areas.users;
  usePageTitle(isAdmin ? "Admin and moderation" : "Moderation");

  if (state.status === "loading") {
    return <p className="loading">Loading…</p>;
  }
  if (state.status === "error") {
    return <LoadProblem error={state.error} httpStatus={state.httpStatus} onRetry={reload} />;
  }
  const summary = state.data;
  return (
    <>
      <h1 className="page-title">{isAdmin ? "Admin and moderation" : "Moderation"}</h1>
      <p className="page-description">
        Keep FENSpace accurate and safe. Every action needs a reason and is kept in the audit log.
      </p>
      <ul className={`card-list ${styles.areas}`}>
        {AREAS.filter((area) => summary.areas[area.key]).map((area) => (
          <li key={area.key} className="col col-third">
            <article className={`card ${styles.area}`}>
              <Icon name={area.icon} size={24} />
              <h2>
                <Link to={area.to}>{area.title}</Link>
              </h2>
              <p>{area.description}</p>
              {area.key === "moderation" ? (
                <p className={styles.areaCount}>
                  {summary.openReportCount === 0
                    ? "No open reports"
                    : pluralize(summary.openReportCount, "open report")}
                </p>
              ) : null}
            </article>
          </li>
        ))}
      </ul>
    </>
  );
}
