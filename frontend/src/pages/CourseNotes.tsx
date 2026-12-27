import { Link, useParams } from "react-router";
import CourseHeader from "../components/CourseHeader.tsx";
import Icon from "../components/Icon.tsx";
import LoadProblem from "../components/LoadProblem.tsx";
import WeekCard from "../components/WeekCard.tsx";
import { useApiData } from "../hooks/useApiData.ts";
import { usePageTitle } from "../hooks/usePageTitle.ts";
import { courseApiUrl, uploadPath } from "../paths.ts";
import type { CourseNotes as CourseNotesData } from "../types.ts";

/**
 * A course's study notes: one card per teaching week with its top note (/courses/:courseId/notes,
 * or /courses/:courseId/notes/:offeringId for another semester).
 */
export default function CourseNotes() {
  const params = useParams();
  const { state, reload } = useApiData<CourseNotesData>(
    courseApiUrl(params.courseId ?? "", "/notes", params.offeringId),
  );
  usePageTitle(
    state.status === "success" ? `Study notes · ${state.data.course.code}` : "Study notes",
  );

  if (state.status === "loading") {
    return <p className="loading">Loading…</p>;
  }
  if (state.status === "error") {
    return <LoadProblem error={state.error} httpStatus={state.httpStatus} onRetry={reload} />;
  }

  const data = state.data;
  const selected = data.selected;
  return (
    <>
      <CourseHeader
        context={data}
        section="notes"
        actions={
          selected ? (
            <Link to={uploadPath(data.course.id, selected.id)} className="button">
              <Icon name="upload-on-primary" size={18} /> Upload notes
            </Link>
          ) : null
        }
      />
      {selected === null ? (
        <div className="empty-state">
          <h2>No semesters listed for this course</h2>
          <p>
            Notes are organized by semester and week, so they&apos;ll appear once the course has a
            semester.
          </p>
        </div>
      ) : (
        <section aria-label={`Weekly notes, ${selected.label}`}>
          <ul className="card-list">
            {data.weeks.map((week) => (
              <li key={week.weekNumber} className="col col-third">
                <WeekCard week={week} courseId={data.course.id} offeringId={selected.id} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
