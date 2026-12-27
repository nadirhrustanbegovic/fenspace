import { useState } from "react";
import { Link } from "react-router";
import FollowButton from "../components/FollowButton.tsx";
import FormField from "../components/FormField.tsx";
import LoadProblem from "../components/LoadProblem.tsx";
import { pluralize } from "../format.ts";
import { useApiData } from "../hooks/useApiData.ts";
import { usePageTitle } from "../hooks/usePageTitle.ts";
import { coursePath } from "../paths.ts";
import type { CourseEntry, ProgramGroup } from "../types.ts";
import styles from "./Courses.module.css";

// The search and the program filter are remembered for the browser tab, so going back from a
// course shows the same list (JS9 29-34).
const SEARCH_KEY = "fenspace-course-search";
const PROGRAM_KEY = "fenspace-course-program";

function readSaved(key: string): string {
  try {
    return sessionStorage.getItem(key) ?? "";
  } catch (error) {
    return "";
  }
}

function save(key: string, value: string) {
  try {
    sessionStorage.setItem(key, value);
  } catch (error) {
    // Storage can be blocked; the filter then resets on the next visit.
  }
}

/** "CS 303" and "cs303" find the same course. */
function compact(text: string): string {
  return text.toLowerCase().replace(/\s+/g, "");
}

/**
 * Live search as in JS12 33-37: trim(), toLowerCase() and indexOf() on the list loaded once,
 * so results update while typing.
 */
export function filterCourses(courses: CourseEntry[], search: string, programId: string) {
  const query = search.trim().toLowerCase();
  return courses.filter((course) => {
    if (programId !== "" && course.programIds.indexOf(Number(programId)) === -1) {
      return false;
    }
    return (
      query === "" ||
      course.title.toLowerCase().indexOf(query) !== -1 ||
      compact(course.code).indexOf(compact(query)) !== -1
    );
  });
}

function CourseCard({ course }: { course: CourseEntry }) {
  const name = `${course.code} ${course.title}`;
  return (
    <article className={`card ${styles.course}`}>
      <div className={styles.follow}>
        <FollowButton courseId={course.id} courseName={name} following={course.following} />
      </div>
      <p className={`text-accent ${styles.code}`}>{course.code}</p>
      <h2 className={styles.title}>{course.title}</h2>
      <p className={styles.summary}>
        {course.latestSemester ? `Latest: ${course.latestSemester}` : "No semesters listed yet"} ·{" "}
        {pluralize(course.noteCount, "note")}
      </p>
      <div className={`button-row ${styles.links}`}>
        <Link
          to={coursePath(course.id, "notes")}
          className="button button-small"
          aria-label={`Study notes for ${name}`}
        >
          Study notes
        </Link>
        <Link
          to={coursePath(course.id, "qa")}
          className="button button-outline button-small"
          aria-label={`Course Q&A for ${name}`}
        >
          Course Q&amp;A
        </Link>
      </div>
    </article>
  );
}

/** The Courses tab (/courses): every course, searchable by code or title and by program. */
export default function Courses() {
  usePageTitle("Courses");
  const { state, reload } = useApiData<{ courses: CourseEntry[]; programs: ProgramGroup[] }>(
    "/api/courses",
  );
  const [search, setSearch] = useState(() => readSaved(SEARCH_KEY));
  const [programId, setProgramId] = useState(() => readSaved(PROGRAM_KEY));

  function changeSearch(value: string) {
    setSearch(value);
    save(SEARCH_KEY, value);
  }

  function changeProgram(value: string) {
    setProgramId(value);
    save(PROGRAM_KEY, value);
  }

  function clearFilters() {
    changeSearch("");
    changeProgram("");
  }

  return (
    <>
      <h1 className="page-title">Courses</h1>
      <p className="page-description">
        Find a course to see its weekly study notes, difficulty ratings, FAQ and discussion.
      </p>

      {state.status === "loading" ? <p className="loading">Loading courses…</p> : null}
      {state.status === "error" ? (
        <LoadProblem error={state.error} httpStatus={state.httpStatus} onRetry={reload} />
      ) : null}
      {state.status === "success" ? (
        <CourseList
          courses={state.data.courses}
          programs={state.data.programs}
          search={search}
          programId={programId}
          onSearch={changeSearch}
          onProgram={changeProgram}
          onClear={clearFilters}
        />
      ) : null}
    </>
  );
}

function CourseList({
  courses,
  programs,
  search,
  programId,
  onSearch,
  onProgram,
  onClear,
}: {
  courses: CourseEntry[];
  programs: ProgramGroup[];
  search: string;
  programId: string;
  onSearch: (value: string) => void;
  onProgram: (value: string) => void;
  onClear: () => void;
}) {
  const matches = filterCourses(courses, search, programId);
  const query = search.trim();

  return (
    <>
      <form
        role="search"
        className={`card ${styles.filters}`}
        onSubmit={(event) => event.preventDefault()}
      >
        <div className={styles.fieldRow}>
          <div className={styles.field}>
            <FormField id="course-search" label="Search courses">
              <input
                id="course-search"
                type="search"
                className="input"
                value={search}
                maxLength={100}
                placeholder="Course code or title"
                onChange={(event) => onSearch(event.target.value)}
              />
            </FormField>
          </div>
          <div className={styles.field}>
            <FormField id="course-program" label="Program">
              <select
                id="course-program"
                className="input"
                value={programId}
                onChange={(event) => onProgram(event.target.value)}
              >
                <option value="">All programs</option>
                {programs.map((group) => (
                  <optgroup key={group.facultyId} label={group.facultyName}>
                    {group.programs.map((program) => (
                      <option key={program.id} value={String(program.id)}>
                        {program.name}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </FormField>
          </div>
        </div>
      </form>

      <p className={styles.count} aria-live="polite">
        {pluralize(matches.length, "course")}
        {query !== "" ? ` matching “${query}”` : ""}
      </p>

      {matches.length === 0 ? (
        <div className="empty-state">
          <h2>No courses found</h2>
          <p>Try a different code or title, or clear the program filter.</p>
          <button type="button" className="button button-outline" onClick={onClear}>
            Clear filters
          </button>
        </div>
      ) : (
        <ul className="card-list">
          {matches.map((course) => (
            <li key={course.id} className="col col-third">
              <CourseCard course={course} />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
