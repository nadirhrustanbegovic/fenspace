import { useParams } from "react-router";
import CourseHeader from "../components/CourseHeader.tsx";
import DifficultyPanel from "../components/DifficultyPanel.tsx";
import Icon from "../components/Icon.tsx";
import LoadProblem from "../components/LoadProblem.tsx";
import OverviewSections from "../components/OverviewSections.tsx";
import QaShell from "../components/QaShell.tsx";
import { formatDate } from "../format.ts";
import { useApiData } from "../hooks/useApiData.ts";
import { usePageTitle } from "../hooks/usePageTitle.ts";
import { courseApiUrl } from "../paths.ts";
import type { CourseOverviewPage } from "../types.ts";
import styles from "./QaOverview.module.css";

/** Course Q&A overview (/courses/:courseId/qa[/:offeringId]): course facts and difficulty. */
export default function QaOverview() {
  const params = useParams();
  const { state, reload } = useApiData<CourseOverviewPage>(
    courseApiUrl(params.courseId ?? "", "/overview", params.offeringId),
  );
  usePageTitle(
    state.status === "success" ? `Course overview · ${state.data.course.code}` : "Course Q&A",
  );

  if (state.status === "loading") {
    return <p className="loading">Loading…</p>;
  }
  if (state.status === "error") {
    return <LoadProblem error={state.error} httpStatus={state.httpStatus} onRetry={reload} />;
  }

  const data = state.data;
  const selected = data.selected;
  if (selected === null) {
    return (
      <>
        <CourseHeader context={data} section="qa" />
        <div className="empty-state">
          <h2>No semester is listed for this course yet</h2>
          <p>Course Q&amp;A opens once the course has a semester in the catalog.</p>
        </div>
      </>
    );
  }

  return (
    <QaShell context={data} tab="overview">
      <section aria-labelledby="overview-heading" className="card">
        <h2 id="overview-heading" className={styles.heading}>
          About {selected.label}
        </h2>
        <p className={styles.instructors}>
          {selected.instructorNames.length > 0
            ? `Taught by ${selected.instructorNames.join(", ")}`
            : "Instructor not listed yet"}
        </p>
        <p className={`alert ${styles.syllabus}`}>
          <Icon name="info" size={18} className={styles.syllabusIcon} /> Always check the current
          syllabus for the authoritative assessment details. Official information below comes from
          the syllabus; student-reported information is what students experienced.
        </p>
        {data.overview !== null ? (
          <>
            <OverviewSections sections={data.overview.sections} />
            <p className={styles.updated}>
              Last updated{" "}
              <time dateTime={data.overview.updatedAt}>{formatDate(data.overview.updatedAt)}</time>
            </p>
          </>
        ) : (
          <p className={styles.none}>
            There&apos;s no overview for {selected.label} yet. The FAQ and discussion may help in
            the meantime.
          </p>
        )}
      </section>

      <DifficultyPanel difficulty={data.difficulty} onSaved={reload} />
    </QaShell>
  );
}
