import { useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { postJson } from "../api.ts";
import FormField, { describedBy, focusFirstError } from "../components/FormField.tsx";
import LoadProblem from "../components/LoadProblem.tsx";
import { setFlash } from "../flash.ts";
import { useApiData } from "../hooks/useApiData.ts";
import { usePageTitle } from "../hooks/usePageTitle.ts";
import { courseApiUrl, questionPath, qaPath } from "../paths.ts";
import {
  QUESTION_DETAILS_MAX_LENGTH,
  QUESTION_TITLE_MAX_LENGTH,
  titleProblem,
} from "../qaLimits.ts";
import type { CourseContext, FieldErrors } from "../types.ts";
import styles from "./AskQuestion.module.css";

const FIELD_ORDER = ["title", "details", "offeringId"];

/** Ask a question in a course's discussion (/courses/:courseId/qa/:offeringId/ask). */
export default function AskQuestion() {
  const params = useParams();
  const navigate = useNavigate();
  const { state, reload } = useApiData<CourseContext>(
    courseApiUrl(params.courseId ?? "", "", params.offeringId),
  );
  const [title, setTitle] = useState("");
  const [details, setDetails] = useState("");
  // The semester from the address, until the student picks another one.
  const [offeringId, setOfferingId] = useState(params.offeringId ?? "");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  usePageTitle(
    state.status === "success" ? `Ask a question · ${state.data.course.code}` : "Ask a question",
  );

  if (state.status === "loading") {
    return <p className="loading">Loading…</p>;
  }
  if (state.status === "error") {
    return <LoadProblem error={state.error} httpStatus={state.httpStatus} onRetry={reload} />;
  }

  const data = state.data;
  const course = data.course;
  const selected = data.selected;
  const backTo = qaPath(course.id, selected ? selected.id : null, "discussion");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const problem = titleProblem(title);
    if (problem !== null) {
      setErrors({ title: problem });
      document.getElementById("title")?.focus();
      return;
    }
    setSubmitting(true);
    setFormError(null);
    const result = await postJson<{ questionId: number }>(`/api/courses/${course.id}/questions`, {
      title: title,
      details: details,
      offeringId: offeringId === "" ? null : Number(offeringId),
    });
    if (result.ok) {
      setFlash("Your question was posted. You'll see answers here.");
      navigate(questionPath(result.data.questionId));
      return;
    }
    setSubmitting(false);
    setErrors(result.fields);
    setFormError(result.error);
    focusFirstError(result.fields, FIELD_ORDER);
  }

  return (
    <div className={styles.page}>
      <nav aria-label="Breadcrumb" className={styles.breadcrumb}>
        <Link to={backTo}>{course.code} · Discussion</Link>
      </nav>
      <h1 className="page-title">Ask a question</h1>
      <p className="page-description">
        Ask other students about {course.code} {course.title}: lectures, assignments, exams or how
        to prepare.
      </p>

      <form className={`card ${styles.form}`} onSubmit={submit} noValidate>
        {formError ? (
          <div className="alert alert-error" role="alert">
            {formError}
          </div>
        ) : null}

        <FormField
          id="title"
          label="Your question"
          hint="One sentence that says what you want to know."
          error={errors.title}
        >
          <input
            id="title"
            className="input"
            value={title}
            maxLength={QUESTION_TITLE_MAX_LENGTH}
            placeholder="e.g. Which chapters does the midterm cover?"
            aria-invalid={errors.title ? true : undefined}
            aria-describedby={describedBy("title", true, errors.title)}
            onChange={(event) => setTitle(event.target.value)}
          />
        </FormField>

        <FormField
          id="details"
          label="Details (optional)"
          hint="What you already tried or found out, so answers can build on it."
          error={errors.details}
        >
          <textarea
            id="details"
            className="input"
            rows={5}
            value={details}
            maxLength={QUESTION_DETAILS_MAX_LENGTH}
            aria-invalid={errors.details ? true : undefined}
            aria-describedby={describedBy("details", true, errors.details)}
            onChange={(event) => setDetails(event.target.value)}
          />
        </FormField>

        <FormField id="offeringId" label="Semester (optional)" error={errors.offeringId}>
          <select
            id="offeringId"
            className="input"
            value={offeringId}
            aria-invalid={errors.offeringId ? true : undefined}
            aria-describedby={describedBy("offeringId", false, errors.offeringId)}
            onChange={(event) => setOfferingId(event.target.value)}
          >
            <option value="">Not about a specific semester</option>
            {data.offerings.map((offering) => (
              <option key={offering.id} value={String(offering.id)}>
                {offering.label}
              </option>
            ))}
          </select>
        </FormField>

        <div className="button-row">
          <button type="submit" className="button button-large" disabled={submitting}>
            {submitting ? "Posting…" : "Post question"}
          </button>
          <Link to={backTo} className="button button-outline button-large">
            Cancel
          </Link>
        </div>
      </form>

      <p className={styles.guidelines}>
        Be kind and stay on topic, and follow the <Link to="/guidelines">community guidelines</Link>
        . Don&apos;t ask for or share answers to assessments that are still open.
      </p>
    </div>
  );
}
