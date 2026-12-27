import { useState, type ChangeEvent, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { postJson, uploadPdf } from "../api.ts";
import FormField, { describedBy, focusFirstError } from "../components/FormField.tsx";
import Icon from "../components/Icon.tsx";
import LoadProblem from "../components/LoadProblem.tsx";
import { NOTE_DESCRIPTION_MAX_LENGTH, NOTE_TITLE_MAX_LENGTH } from "../components/NoteItem.tsx";
import { setFlash } from "../flash.ts";
import { formatFileSize } from "../format.ts";
import { useApiData } from "../hooks/useApiData.ts";
import { usePageTitle } from "../hooks/usePageTitle.ts";
import { courseApiUrl, coursePath, weekPath } from "../paths.ts";
import type { CourseNotes, FieldErrors, UploadedFile } from "../types.ts";
import styles from "./UploadNotes.module.css";

// The same limits as the server (D-15); the server checks everything again, including
// whether the file really is a PDF.
const MAX_FILE_BYTES = 20 * 1024 * 1024;
const FIELD_ORDER = ["weekNumber", "title", "description", "file", "confirmRights"];

function checkFile(file: File): string | null {
  if (file.size === 0) {
    return "The file is empty.";
  }
  if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
    return "Only PDF files can be uploaded for now.";
  }
  if (file.size > MAX_FILE_BYTES) {
    return "The file is larger than 20 MB.";
  }
  return null;
}

/**
 * Upload form (/courses/:courseId/notes/:offeringId/upload, optionally .../weeks/:week/upload).
 * Two steps (D-48): choosing a file sends it to /api/uploads at once, so a wrong file is
 * reported right away; submitting the form then shares the note.
 */
export default function UploadNotes() {
  usePageTitle("Upload notes");
  const params = useParams();
  const navigate = useNavigate();
  const { state, reload } = useApiData<CourseNotes>(
    courseApiUrl(params.courseId ?? "", "/notes", params.offeringId),
  );

  const [weekNumber, setWeekNumber] = useState(params.week ?? "");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [confirmRights, setConfirmRights] = useState(false);
  const [upload, setUpload] = useState<UploadedFile | null>(null);
  const [uploading, setUploading] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (state.status === "loading") {
    return <p className="loading">Loading…</p>;
  }
  if (state.status === "error") {
    return <LoadProblem error={state.error} httpStatus={state.httpStatus} onRetry={reload} />;
  }
  const data = state.data;
  const course = data.course;
  const offering = data.selected;
  if (offering === null) {
    return (
      <LoadProblem
        error="This course has no semester to upload notes to."
        httpStatus={404}
        onRetry={reload}
      />
    );
  }
  // A week from the URL that the semester doesn't have is simply not preselected.
  const weekIsValid = Number(weekNumber) >= 1 && Number(weekNumber) <= offering.weekCount;
  const cancelTo =
    params.week && weekIsValid
      ? weekPath(course.id, offering.id, Number(params.week))
      : coursePath(course.id, "notes", offering.id);

  function setError(field: string, message: string | null) {
    const next: FieldErrors = {};
    for (const key in errors) {
      if (key !== field) {
        next[key] = errors[key];
      }
    }
    if (message !== null) {
      next[field] = message;
    }
    setErrors(next);
  }

  async function chooseFile(event: ChangeEvent<HTMLInputElement>) {
    const files = event.target.files;
    const file = files !== null && files.length > 0 ? files[0] : null;
    setUpload(null);
    if (file === null) {
      setError("file", null);
      return;
    }
    const problem = checkFile(file);
    if (problem !== null) {
      setError("file", problem);
      return;
    }
    setError("file", null);
    setUploading(true);
    const result = await uploadPdf<{ upload: UploadedFile }>(
      `/api/uploads?name=${encodeURIComponent(file.name)}`,
      file,
    );
    setUploading(false);
    if (result.ok) {
      setUpload(result.data.upload);
    } else {
      setError("file", result.fields.file ?? result.error);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (offering === null) {
      return;
    }
    const found: FieldErrors = {};
    if (!weekIsValid) {
      found.weekNumber = "Choose a week.";
    }
    if (title.trim() === "") {
      found.title = "Give your notes a title.";
    } else if (title.trim().length < 3) {
      found.title = "Use at least 3 characters.";
    }
    if (upload === null) {
      found.file = uploading
        ? "Please wait until the file has finished uploading."
        : (errors.file ?? "Choose a PDF file to upload.");
    }
    if (!confirmRights) {
      found.confirmRights = "Confirm that you're allowed to share this file.";
    }
    if (Object.keys(found).length > 0 || upload === null) {
      setErrors(found);
      setFormError("Please fix the highlighted fields.");
      focusFirstError(found, FIELD_ORDER);
      return;
    }

    setSubmitting(true);
    setFormError(null);
    const result = await postJson<{ courseId: number; offeringId: number; weekNumber: number }>(
      "/api/notes",
      {
        offeringId: offering.id,
        weekNumber: Number(weekNumber),
        title: title,
        description: description,
        confirmRights: confirmRights,
        uploadId: upload.id,
      },
    );
    if (result.ok) {
      setFlash("Thanks! Your notes are now available to other students.");
      navigate(weekPath(result.data.courseId, result.data.offeringId, result.data.weekNumber));
      return;
    }
    setSubmitting(false);
    setErrors(result.fields);
    setFormError(result.error);
    if (result.fields.file !== undefined) {
      // The upload expired: the student has to choose the file again.
      setUpload(null);
      const input = document.getElementById("file") as HTMLInputElement | null;
      if (input !== null) {
        input.value = "";
      }
    }
    focusFirstError(result.fields, FIELD_ORDER);
  }

  let fileHint = "PDF only, up to 20 MB. The file is checked as soon as you choose it.";
  if (uploading) {
    fileHint = "Uploading and checking your file…";
  } else if (upload !== null) {
    fileHint = `${upload.fileName} · ${formatFileSize(upload.sizeBytes)} · ready to share`;
  }

  return (
    <div className={styles.page}>
      <nav aria-label="Breadcrumb" className={styles.breadcrumb}>
        <Link to={coursePath(course.id, "notes", offering.id)}>
          {course.code} · {offering.label}
        </Link>
      </nav>
      <h1 className="page-title">Upload notes</h1>
      <p className="page-description">
        Share notes for {course.code} {course.title}, {offering.label}. Other students can preview,
        download and upvote them.
      </p>

      <form className={`card ${styles.form}`} onSubmit={submit} noValidate>
        {formError ? (
          <div className="alert alert-error" role="alert">
            {formError}
          </div>
        ) : null}

        <FormField id="weekNumber" label="Week" error={errors.weekNumber}>
          <select
            id="weekNumber"
            className="input"
            value={weekIsValid ? weekNumber : ""}
            aria-invalid={errors.weekNumber ? true : undefined}
            aria-describedby={describedBy("weekNumber", false, errors.weekNumber)}
            onChange={(event) => setWeekNumber(event.target.value)}
          >
            <option value="" disabled>
              Choose a week
            </option>
            {data.weeks.map((week) => (
              <option key={week.weekNumber} value={String(week.weekNumber)}>
                Week {week.weekNumber}
              </option>
            ))}
          </select>
        </FormField>

        <FormField id="title" label="Title" error={errors.title}>
          <input
            id="title"
            className="input"
            value={title}
            maxLength={NOTE_TITLE_MAX_LENGTH}
            placeholder="e.g. Lecture summary with worked examples"
            aria-invalid={errors.title ? true : undefined}
            aria-describedby={describedBy("title", false, errors.title)}
            onChange={(event) => setTitle(event.target.value)}
          />
        </FormField>

        <FormField
          id="description"
          label="Description (optional)"
          hint="What's covered, and anything that helps others decide if it's useful."
          error={errors.description}
        >
          <textarea
            id="description"
            className="input"
            rows={3}
            value={description}
            maxLength={NOTE_DESCRIPTION_MAX_LENGTH}
            aria-invalid={errors.description ? true : undefined}
            aria-describedby={describedBy("description", true, errors.description)}
            onChange={(event) => setDescription(event.target.value)}
          />
        </FormField>

        <FormField
          id="file"
          label="PDF file"
          hint={
            upload !== null ? (
              <>
                <Icon name="check" size={16} className={styles.hintIcon} /> {fileHint}
              </>
            ) : (
              fileHint
            )
          }
          error={errors.file}
        >
          <input
            id="file"
            type="file"
            accept=".pdf,application/pdf"
            className={`input ${styles.fileInput}`}
            disabled={uploading || submitting}
            aria-invalid={errors.file ? true : undefined}
            aria-describedby={describedBy("file", true, errors.file)}
            onChange={chooseFile}
          />
        </FormField>

        <div className="form-field">
          <div className="checkbox-field">
            <input
              id="confirmRights"
              type="checkbox"
              checked={confirmRights}
              aria-invalid={errors.confirmRights ? true : undefined}
              aria-describedby={describedBy("confirmRights", false, errors.confirmRights)}
              onChange={(event) => setConfirmRights(event.target.checked)}
            />
            <label htmlFor="confirmRights">
              I wrote these notes or have permission to share them, and they don&apos;t contain
              answers to assessments that are still open.
            </label>
          </div>
          {errors.confirmRights ? (
            <p id="confirmRights-error" className="form-error">
              {errors.confirmRights}
            </p>
          ) : null}
        </div>

        <div className="button-row">
          <button type="submit" className="button button-large" disabled={submitting || uploading}>
            {submitting ? "Sharing…" : "Share notes"}
          </button>
          <Link to={cancelTo} className="button button-outline button-large">
            Cancel
          </Link>
        </div>
      </form>

      <p className={styles.guidelines}>
        Please follow the <Link to="/guidelines">community guidelines</Link>: share only your own
        notes or material you&apos;re allowed to share, and never answers to open assessments.
      </p>
    </div>
  );
}
