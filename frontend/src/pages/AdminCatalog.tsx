import { useState, type FormEvent } from "react";
import { Link } from "react-router";
import { sendJson } from "../api.ts";
import AdminBack from "../components/AdminBack.tsx";
import FormField, { describedBy, focusFirstError } from "../components/FormField.tsx";
import Icon from "../components/Icon.tsx";
import LoadProblem from "../components/LoadProblem.tsx";
import { formatDay, pluralize } from "../format.ts";
import { useApiData } from "../hooks/useApiData.ts";
import { usePageTitle } from "../hooks/usePageTitle.ts";
import { adminCoursePath } from "../paths.ts";
import type { CourseEntry, FieldErrors, SemesterAdminView } from "../types.ts";
import { filterCourses } from "./Courses.tsx";
import styles from "./Admin.module.css";

const STATUS_LABELS = { current: "Running now", past: "Past", upcoming: "Upcoming" };
const MAX_WEEKS = 30;

/**
 * The course catalog (/admin/catalog): semester dates and teaching weeks, and a course list
 * that leads to each course's semesters, professors and overviews. Changes go into the audit
 * log; notes in weeks a semester no longer has are kept but not shown (D-51).
 */
export default function AdminCatalog() {
  usePageTitle("Course catalog");
  return (
    <>
      <AdminBack />
      <h1 className="page-title">Course catalog</h1>
      <p className="page-description">
        Semester dates and weeks, which semesters each course runs in, its professor and the
        overview students see. Changes are kept in the audit log.
      </p>
      <Semesters />
      <Courses />
    </>
  );
}

function Semesters() {
  const { state, reload } = useApiData<{ semesters: SemesterAdminView[] }>(
    "/api/admin/catalog/semesters",
  );
  const [notice, setNotice] = useState<string | null>(null);

  return (
    <section aria-labelledby="semesters-heading" className={styles.section}>
      <h2 id="semesters-heading">Semesters</h2>
      <p className={styles.sectionIntro}>
        The dates decide which semester is shown first. Students can share notes for each teaching
        week; notes in weeks you remove are hidden until the weeks come back.
      </p>
      {notice !== null ? (
        <div className="alert alert-success" role="status">
          <Icon name="check" size={18} /> {notice}
        </div>
      ) : null}
      {state.status === "loading" ? <p className="loading">Loading…</p> : null}
      {state.status === "error" ? (
        <LoadProblem error={state.error} httpStatus={state.httpStatus} onRetry={reload} />
      ) : null}
      {state.status === "success" ? (
        <ul className={styles.list}>
          {state.data.semesters.map((semester) => (
            <li key={semester.id}>
              <SemesterCard
                semester={semester}
                onSaved={() => {
                  setNotice(`${semester.label} was saved.`);
                  reload();
                }}
              />
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}

function SemesterCard({ semester, onSaved }: { semester: SemesterAdminView; onSaved: () => void }) {
  const [editing, setEditing] = useState(false);
  const headingId = `semester-${semester.id}`;
  return (
    <article aria-labelledby={headingId} className="card">
      <p className={styles.kicker}>
        <span className="badge badge-outline">{STATUS_LABELS[semester.status]}</span>
      </p>
      <h3 id={headingId} className={styles.itemTitle}>
        {semester.label}
      </h3>
      <p className={styles.meta}>
        {formatDay(semester.startsOn)} to {formatDay(semester.endsOn)} ·{" "}
        {pluralize(semester.weekCount, "teaching week")}
      </p>
      {editing ? (
        <SemesterForm
          semester={semester}
          onCancel={() => setEditing(false)}
          onSaved={() => {
            setEditing(false);
            onSaved();
          }}
        />
      ) : (
        <p className={styles.actions}>
          <button
            type="button"
            className="button button-outline button-small"
            onClick={() => setEditing(true)}
          >
            <Icon name="pencil" size={16} /> Edit
            <span className="visually-hidden"> {semester.label}</span>
          </button>
        </p>
      )}
    </article>
  );
}

function SemesterForm({
  semester,
  onCancel,
  onSaved,
}: {
  semester: SemesterAdminView;
  onCancel: () => void;
  onSaved: () => void;
}) {
  const base = `semester-${semester.id}`;
  const ids = { startsOn: `${base}-start`, endsOn: `${base}-end`, weekCount: `${base}-weeks` };
  const order = [ids.startsOn, ids.endsOn, ids.weekCount];
  const [startsOn, setStartsOn] = useState(semester.startsOn);
  const [endsOn, setEndsOn] = useState(semester.endsOn);
  const [weekCount, setWeekCount] = useState(String(semester.weekCount));
  const [errors, setErrors] = useState<FieldErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const weeks = Number(weekCount);
    if (
      Number.isInteger(weeks) &&
      weeks >= 1 &&
      weeks < semester.weekCount &&
      !window.confirm(
        `Use ${weeks} weeks instead of ${semester.weekCount}? Notes shared for the later weeks are hidden until you add the weeks back.`,
      )
    ) {
      return;
    }
    setSaving(true);
    setError(null);
    const result = await sendJson<{ status: string }>(
      "PUT",
      `/api/admin/catalog/semesters/${semester.id}`,
      { startsOn: startsOn, endsOn: endsOn, weekCount: weekCount },
    );
    setSaving(false);
    if (result.ok) {
      onSaved();
      return;
    }
    const fieldErrors: FieldErrors = {};
    if (result.fields.startsOn) {
      fieldErrors[ids.startsOn] = result.fields.startsOn;
    }
    if (result.fields.endsOn) {
      fieldErrors[ids.endsOn] = result.fields.endsOn;
    }
    if (result.fields.weekCount) {
      fieldErrors[ids.weekCount] = result.fields.weekCount;
    }
    setErrors(fieldErrors);
    setError(result.error);
    focusFirstError(fieldErrors, order);
  }

  return (
    <form onSubmit={submit} noValidate className={`${styles.form} ${styles.actions}`}>
      {error !== null ? (
        <div className="alert alert-error" role="alert">
          {error}
        </div>
      ) : null}
      <div className={styles.fieldRow}>
        <div className={styles.half}>
          <FormField id={ids.startsOn} label="First day" error={errors[ids.startsOn]}>
            <input
              id={ids.startsOn}
              type="date"
              className="input"
              value={startsOn}
              autoFocus
              aria-invalid={errors[ids.startsOn] ? true : undefined}
              aria-describedby={describedBy(ids.startsOn, false, errors[ids.startsOn])}
              onChange={(event) => setStartsOn(event.target.value)}
            />
          </FormField>
        </div>
        <div className={styles.half}>
          <FormField id={ids.endsOn} label="Last day" error={errors[ids.endsOn]}>
            <input
              id={ids.endsOn}
              type="date"
              className="input"
              value={endsOn}
              aria-invalid={errors[ids.endsOn] ? true : undefined}
              aria-describedby={describedBy(ids.endsOn, false, errors[ids.endsOn])}
              onChange={(event) => setEndsOn(event.target.value)}
            />
          </FormField>
        </div>
      </div>
      <FormField
        id={ids.weekCount}
        label="Teaching weeks"
        hint={`1 to ${MAX_WEEKS}. Students share notes for each week.`}
        error={errors[ids.weekCount]}
      >
        <input
          id={ids.weekCount}
          type="number"
          className="input"
          min={1}
          max={MAX_WEEKS}
          step={1}
          value={weekCount}
          aria-invalid={errors[ids.weekCount] ? true : undefined}
          aria-describedby={describedBy(ids.weekCount, true, errors[ids.weekCount])}
          onChange={(event) => setWeekCount(event.target.value)}
        />
      </FormField>
      <div className="button-row">
        <button type="submit" className="button button-small" disabled={saving}>
          {saving ? "Saving…" : "Save semester"}
        </button>
        <button type="button" className="button button-outline button-small" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}

function Courses() {
  const { state, reload } = useApiData<{ courses: CourseEntry[] }>("/api/courses");
  const [search, setSearch] = useState("");

  return (
    <section aria-labelledby="courses-heading" className={styles.section}>
      <h2 id="courses-heading">Courses</h2>
      <p className={styles.sectionIntro}>
        Choose a course to add a semester, set its professor or edit its overview.
      </p>
      {state.status === "loading" ? <p className="loading">Loading…</p> : null}
      {state.status === "error" ? (
        <LoadProblem error={state.error} httpStatus={state.httpStatus} onRetry={reload} />
      ) : null}
      {state.status === "success" ? (
        <CourseFilter courses={state.data.courses} search={search} onSearch={setSearch} />
      ) : null}
    </section>
  );
}

function CourseFilter({
  courses,
  search,
  onSearch,
}: {
  courses: CourseEntry[];
  search: string;
  onSearch: (value: string) => void;
}) {
  // The list filters while typing (JS12 33-37); 25 rows at most, so long lists stay short.
  const matches = filterCourses(courses, search, "");
  const shown = matches.slice(0, 25);
  return (
    <>
      <form
        role="search"
        className={`card ${styles.searchForm}`}
        onSubmit={(e) => e.preventDefault()}
      >
        <FormField id="catalog-course-search" label="Find a course">
          <input
            id="catalog-course-search"
            type="search"
            className="input"
            value={search}
            maxLength={100}
            placeholder="Course code or title"
            onChange={(event) => onSearch(event.target.value)}
          />
        </FormField>
      </form>
      <p role="status" className={styles.count}>
        {matches.length > shown.length
          ? `${shown.length} of ${matches.length} courses. Type to narrow the list.`
          : pluralize(matches.length, "course")}
      </p>
      {shown.length > 0 ? (
        <section aria-label="Matching courses" className={`card ${styles.rowsCard}`}>
          <ul className={styles.rows}>
            {shown.map((course) => (
              <li key={course.id}>
                <Link to={adminCoursePath(course.id)}>
                  {course.code} {course.title}
                </Link>
                <p className={styles.detailText}>
                  {course.latestSemester !== null
                    ? `Latest semester: ${course.latestSemester}`
                    : "No semesters yet"}
                </p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </>
  );
}
