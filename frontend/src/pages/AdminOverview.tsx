import { useState, type FormEvent } from "react";
import { Link, useParams } from "react-router";
import { sendJson } from "../api.ts";
import AdminBack from "../components/AdminBack.tsx";
import FormField, { describedBy, focusFirstError } from "../components/FormField.tsx";
import Icon from "../components/Icon.tsx";
import LoadProblem from "../components/LoadProblem.tsx";
import { formatDate } from "../format.ts";
import { useApiData } from "../hooks/useApiData.ts";
import { usePageTitle } from "../hooks/usePageTitle.ts";
import { adminCoursePath, qaPath } from "../paths.ts";
import type {
  FieldErrors,
  OverviewEditor,
  OverviewForm,
  OverviewKind,
  OverviewSource,
} from "../types.ts";
import styles from "./Admin.module.css";

const TEXT_MAX_LENGTH = 2000;
const SOURCE_NOTE_MAX_LENGTH = 200;

const SECTIONS: { kind: OverviewKind; title: string; hint: string; rows: number }[] = [
  {
    kind: "assessment",
    title: "Assessment",
    hint: "One part per line with its weight, like “Midterm exam: 30”. The weights can add up to 100% at most.",
    rows: 5,
  },
  {
    kind: "attendance",
    title: "Attendance",
    hint: "The attendance rule, in a sentence or two.",
    rows: 3,
  },
  {
    kind: "resources",
    title: "Resources",
    hint: "One book, website or other resource per line.",
    rows: 4,
  },
  {
    kind: "advice",
    title: "Advice",
    hint: "Tips that help students in this course.",
    rows: 3,
  },
];

/**
 * Edit the overview of one course semester (/admin/catalog/offerings/:offeringId/overview).
 * Each section has a text box, where the information comes from and a short source note.
 * Empty sections are left out; the server checks and parses everything again.
 */
export default function AdminOverview() {
  const params = useParams();
  const { state, reload } = useApiData<OverviewEditor>(
    `/api/admin/catalog/offerings/${encodeURIComponent(params.offeringId ?? "")}/overview`,
  );
  // Kept here: the form starts again from the saved overview after each save.
  const [notice, setNotice] = useState<string | null>(null);
  usePageTitle(
    state.status === "success" ? `Overview · ${state.data.course.code}` : "Course overview",
  );

  if (state.status === "loading") {
    return <p className="loading">Loading…</p>;
  }
  if (state.status === "error") {
    return <LoadProblem error={state.error} httpStatus={state.httpStatus} onRetry={reload} />;
  }
  return (
    <EditorForm
      key={state.data.updatedAt ?? "new"}
      editor={state.data}
      notice={notice}
      onSaving={() => setNotice(null)}
      onSaved={(message) => {
        setNotice(message);
        reload();
      }}
    />
  );
}

function EditorForm({
  editor,
  notice,
  onSaving,
  onSaved,
}: {
  editor: OverviewEditor;
  notice: string | null;
  onSaving: () => void;
  onSaved: (notice: string) => void;
}) {
  const [form, setForm] = useState<OverviewForm>(editor.form);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const course = editor.course;

  /** A copy of the form with one value of one section changed (no spread syntax, D-44). */
  function update(kind: OverviewKind, field: "content" | "source" | "sourceNote", value: string) {
    const next: OverviewForm = {
      assessment: form.assessment,
      attendance: form.attendance,
      resources: form.resources,
      advice: form.advice,
    };
    const section = {
      content: form[kind].content,
      source: form[kind].source,
      sourceNote: form[kind].sourceNote,
    };
    if (field === "source") {
      section.source = value === "student" ? "student" : "official";
    } else {
      section[field] = value;
    }
    next[kind] = section;
    setForm(next);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    onSaving();
    const result = await sendJson<{ status: string; sectionCount: number }>(
      "PUT",
      `/api/admin/catalog/offerings/${editor.offeringId}/overview`,
      form,
    );
    setSaving(false);
    if (result.ok) {
      onSaved(
        result.data.sectionCount === 0
          ? "Saved. The overview is empty, so students see no overview for this semester."
          : "The overview was saved. Students see it on the course's Q&A page.",
      );
      return;
    }
    // The server names fields "assessment.content"; the boxes use "assessment-content".
    const fieldErrors: FieldErrors = {};
    for (const key in result.fields) {
      fieldErrors[key.replace(".", "-")] = result.fields[key];
    }
    setErrors(fieldErrors);
    setError(result.error);
    const order: string[] = [];
    SECTIONS.forEach((section) => {
      order.push(`${section.kind}-content`, `${section.kind}-sourceNote`);
    });
    focusFirstError(fieldErrors, order);
  }

  return (
    <>
      <AdminBack to={adminCoursePath(course.id)} label={`${course.code} in the catalog`} />
      <p className={`text-accent ${styles.kicker}`}>
        {course.code} · {editor.periodLabel}
      </p>
      <h1 className="page-title">Course overview</h1>
      <p className="page-description">
        What students see first on the Q&A page of {course.code} for {editor.periodLabel}. Leave a
        section empty to leave it out.
        {editor.updatedAt !== null ? ` Last saved on ${formatDate(editor.updatedAt)}.` : ""}
      </p>
      {notice !== null ? (
        <div className={`alert alert-success ${styles.notice}`} role="status">
          <Icon name="check" size={18} /> {notice}{" "}
          <Link to={qaPath(course.id, editor.offeringId, "overview")}>See the overview</Link>
        </div>
      ) : null}

      <form onSubmit={submit} noValidate className={styles.section}>
        {error !== null ? (
          <div className="alert alert-error" role="alert">
            {error}
          </div>
        ) : null}
        {SECTIONS.map((section) => {
          const value = form[section.kind];
          const contentId = `${section.kind}-content`;
          const noteId = `${section.kind}-sourceNote`;
          const headingId = `${section.kind}-heading`;
          return (
            <section
              key={section.kind}
              aria-labelledby={headingId}
              className={`card ${styles.sectionForm}`}
            >
              <h2 id={headingId}>{section.title}</h2>
              <p className={styles.sectionHint}>{section.hint}</p>
              <FormField id={contentId} label={`${section.title} text`} error={errors[contentId]}>
                <textarea
                  id={contentId}
                  className="input"
                  rows={section.rows}
                  value={value.content}
                  maxLength={TEXT_MAX_LENGTH}
                  aria-invalid={errors[contentId] ? true : undefined}
                  aria-describedby={describedBy(contentId, false, errors[contentId])}
                  onChange={(event) => update(section.kind, "content", event.target.value)}
                />
              </FormField>
              <SourceChoice
                kind={section.kind}
                title={section.title}
                value={value.source}
                onChange={(source) => update(section.kind, "source", source)}
              />
              <FormField
                id={noteId}
                label="Source note"
                hint="Where this comes from, such as “Course syllabus, Fall 2026/27”."
                error={errors[noteId]}
              >
                <input
                  id={noteId}
                  className="input"
                  value={value.sourceNote}
                  maxLength={SOURCE_NOTE_MAX_LENGTH}
                  aria-invalid={errors[noteId] ? true : undefined}
                  aria-describedby={describedBy(noteId, true, errors[noteId])}
                  onChange={(event) => update(section.kind, "sourceNote", event.target.value)}
                />
              </FormField>
            </section>
          );
        })}
        <div className={`button-row ${styles.saveBar}`}>
          <button type="submit" className="button" disabled={saving}>
            {saving ? "Saving…" : "Save overview"}
          </button>
          <Link to={adminCoursePath(course.id)} className="button button-outline">
            Cancel
          </Link>
        </div>
      </form>
    </>
  );
}

function SourceChoice({
  kind,
  title,
  value,
  onChange,
}: {
  kind: OverviewKind;
  title: string;
  value: OverviewSource;
  onChange: (value: OverviewSource) => void;
}) {
  const name = `${kind}-source`;
  return (
    <fieldset className={styles.choices}>
      <legend className="form-label">Where does the {title.toLowerCase()} come from?</legend>
      <div className={`checkbox-field ${styles.choice}`}>
        <input
          id={`${name}-official`}
          type="radio"
          name={name}
          value="official"
          checked={value === "official"}
          onChange={() => onChange("official")}
        />
        <label htmlFor={`${name}-official`}>Official: checked against the syllabus</label>
      </div>
      <div className={`checkbox-field ${styles.choice}`}>
        <input
          id={`${name}-student`}
          type="radio"
          name={name}
          value="student"
          checked={value === "student"}
          onChange={() => onChange("student")}
        />
        <label htmlFor={`${name}-student`}>From students: what students report</label>
      </div>
    </fieldset>
  );
}
