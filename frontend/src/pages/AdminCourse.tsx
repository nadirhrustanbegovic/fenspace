import { useState, type FormEvent } from "react";
import { Link, useParams } from "react-router";
import { postJson, sendJson } from "../api.ts";
import AdminBack from "../components/AdminBack.tsx";
import FormField, { describedBy, focusFirstError } from "../components/FormField.tsx";
import Icon from "../components/Icon.tsx";
import LoadProblem from "../components/LoadProblem.tsx";
import { useApiData } from "../hooks/useApiData.ts";
import { usePageTitle } from "../hooks/usePageTitle.ts";
import { overviewEditPath, qaPath } from "../paths.ts";
import type { CourseAdminView, FieldErrors, OfferingAdminView } from "../types.ts";
import styles from "./Admin.module.css";

type Professor = { id: number; name: string };

/** A select box of professors, with "No professor listed" first. */
function ProfessorSelect({
  id,
  professors,
  value,
  error,
  onChange,
}: {
  id: string;
  professors: Professor[];
  value: string;
  error: string | undefined;
  onChange: (value: string) => void;
}) {
  return (
    <select
      id={id}
      className="input"
      value={value}
      aria-invalid={error ? true : undefined}
      aria-describedby={describedBy(id, false, error)}
      onChange={(event) => onChange(event.target.value)}
    >
      <option value="">No professor listed</option>
      {professors.map((professor) => (
        <option key={professor.id} value={String(professor.id)}>
          {professor.name}
        </option>
      ))}
    </select>
  );
}

/**
 * One course in the catalog (/admin/catalog/courses/:courseId): its semesters with their
 * professor and overview, and a form to add the course to another semester.
 */
export default function AdminCourse() {
  const params = useParams();
  const { state, reload } = useApiData<CourseAdminView>(
    `/api/admin/catalog/courses/${encodeURIComponent(params.courseId ?? "")}`,
  );
  const [notice, setNotice] = useState<string | null>(null);
  usePageTitle(state.status === "success" ? `${state.data.course.code} · Catalog` : "Catalog");

  if (state.status === "loading") {
    return <p className="loading">Loading…</p>;
  }
  if (state.status === "error") {
    return <LoadProblem error={state.error} httpStatus={state.httpStatus} onRetry={reload} />;
  }
  const view = state.data;

  function changed(message: string) {
    setNotice(message);
    reload();
  }

  return (
    <>
      <AdminBack to="/admin/catalog" label="Course catalog" />
      <p className={`text-accent ${styles.kicker}`}>{view.course.code}</p>
      <h1 className="page-title">{view.course.title}</h1>
      <p className="page-description">
        The semesters this course runs in, the professor of each and the overview students see on
        the course's Q&A page.
      </p>
      {notice !== null ? (
        <div className={`alert alert-success ${styles.notice}`} role="status">
          <Icon name="check" size={18} /> {notice}
        </div>
      ) : null}

      <section aria-labelledby="offerings-heading" className={styles.section}>
        <h2 id="offerings-heading">Semesters</h2>
        {view.offerings.length === 0 ? (
          <p className={`muted ${styles.empty}`}>
            This course isn't listed in any semester yet. Add one below.
          </p>
        ) : (
          <ul className={styles.list}>
            {view.offerings.map((offering) => (
              <li key={offering.id}>
                <OfferingCard
                  courseId={view.course.id}
                  offering={offering}
                  professors={view.professors}
                  onSaved={changed}
                />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="add-offering-heading" className={styles.section}>
        <h2 id="add-offering-heading">Add a semester</h2>
        {view.availableSemesters.length === 0 ? (
          <p className="muted">The course is already listed in every semester.</p>
        ) : (
          <AddOfferingForm view={view} onAdded={changed} />
        )}
      </section>
    </>
  );
}

function OfferingCard({
  courseId,
  offering,
  professors,
  onSaved,
}: {
  courseId: number;
  offering: OfferingAdminView;
  professors: Professor[];
  onSaved: (notice: string) => void;
}) {
  const id = `offering-${offering.id}-professor`;
  const [professorId, setProfessorId] = useState(
    offering.professorId === null ? "" : String(offering.professorId),
  );
  const [error, setError] = useState<string | undefined>(undefined);
  const [saving, setSaving] = useState(false);
  const headingId = `offering-${offering.id}`;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    const result = await sendJson<{ status: string }>(
      "PUT",
      `/api/admin/catalog/offerings/${offering.id}`,
      { professorId: professorId === "" ? null : professorId },
    );
    setSaving(false);
    if (result.ok) {
      setError(undefined);
      onSaved(`The professor for ${offering.periodLabel} was saved.`);
      return;
    }
    setError(result.fields.professorId ?? result.error);
    document.getElementById(id)?.focus();
  }

  return (
    <article aria-labelledby={headingId} className="card">
      <h3 id={headingId} className={styles.itemTitle}>
        {offering.periodLabel}
      </h3>
      <form onSubmit={submit} noValidate className={`${styles.form} ${styles.actions}`}>
        <FormField id={id} label="Professor" error={error}>
          <ProfessorSelect
            id={id}
            professors={professors}
            value={professorId}
            error={error}
            onChange={setProfessorId}
          />
        </FormField>
        <div className="button-row">
          <button type="submit" className="button button-small" disabled={saving}>
            {saving ? "Saving…" : "Save professor"}
            <span className="visually-hidden"> for {offering.periodLabel}</span>
          </button>
        </div>
      </form>
      <p className={`button-row ${styles.links}`}>
        <Link to={overviewEditPath(offering.id)} className="button button-outline button-small">
          <Icon name="pencil" size={16} /> {offering.hasOverview ? "Edit overview" : "Add overview"}
          <span className="visually-hidden"> for {offering.periodLabel}</span>
        </Link>
        <Link
          to={qaPath(courseId, offering.id, "overview")}
          className="button button-ghost button-small"
        >
          <Icon name="eye" size={16} /> See it as students do
          <span className="visually-hidden"> ({offering.periodLabel})</span>
        </Link>
      </p>
    </article>
  );
}

function AddOfferingForm({
  view,
  onAdded,
}: {
  view: CourseAdminView;
  onAdded: (notice: string) => void;
}) {
  const ids = { semesterId: "new-offering-semester", professorId: "new-offering-professor" };
  const order = [ids.semesterId, ids.professorId];
  const [semesterId, setSemesterId] = useState(String(view.availableSemesters[0].id));
  const [professorId, setProfessorId] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    const result = await postJson<{ offeringId: number }>(
      `/api/admin/catalog/courses/${view.course.id}/offerings`,
      { semesterId: semesterId, professorId: professorId === "" ? null : professorId },
    );
    setSaving(false);
    if (result.ok) {
      const semester = view.availableSemesters.find((item) => String(item.id) === semesterId);
      onAdded(
        `${view.course.code} is now listed in ${semester ? semester.label : "the semester"}.`,
      );
      return;
    }
    const fieldErrors: FieldErrors = {};
    if (result.fields.semesterId) {
      fieldErrors[ids.semesterId] = result.fields.semesterId;
    }
    if (result.fields.professorId) {
      fieldErrors[ids.professorId] = result.fields.professorId;
    }
    setErrors(fieldErrors);
    setError(result.error);
    focusFirstError(fieldErrors, order);
  }

  return (
    <form onSubmit={submit} noValidate className={`card ${styles.form}`}>
      {error !== null ? (
        <div className="alert alert-error" role="alert">
          {error}
        </div>
      ) : null}
      <FormField id={ids.semesterId} label="Semester" error={errors[ids.semesterId]}>
        <select
          id={ids.semesterId}
          className="input"
          value={semesterId}
          aria-invalid={errors[ids.semesterId] ? true : undefined}
          aria-describedby={describedBy(ids.semesterId, false, errors[ids.semesterId])}
          onChange={(event) => setSemesterId(event.target.value)}
        >
          {view.availableSemesters.map((semester) => (
            <option key={semester.id} value={String(semester.id)}>
              {semester.label}
            </option>
          ))}
        </select>
      </FormField>
      <FormField id={ids.professorId} label="Professor" error={errors[ids.professorId]}>
        <ProfessorSelect
          id={ids.professorId}
          professors={view.professors}
          value={professorId}
          error={errors[ids.professorId]}
          onChange={setProfessorId}
        />
      </FormField>
      <div className="button-row">
        <button type="submit" className="button button-small" disabled={saving}>
          <Icon name="plus" size={16} /> {saving ? "Adding…" : "Add semester"}
        </button>
      </div>
    </form>
  );
}
