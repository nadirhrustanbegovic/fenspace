import { useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import CourseHeader from "../components/CourseHeader.tsx";
import Icon from "../components/Icon.tsx";
import LoadProblem from "../components/LoadProblem.tsx";
import NoteItem from "../components/NoteItem.tsx";
import ToggleGroup from "../components/ToggleGroup.tsx";
import { clearFlash, readFlash } from "../flash.ts";
import { pluralize } from "../format.ts";
import { useApiData } from "../hooks/useApiData.ts";
import { usePageTitle } from "../hooks/usePageTitle.ts";
import { courseApiUrl, coursePath, focusLinkedPost, uploadPath } from "../paths.ts";
import type { NoteView, WeekNotes } from "../types.ts";
import styles from "./WeekNotesPage.module.css";

type SortOrder = "top" | "new";

/** Newest first; the server already sends the notes ranked by votes (JS12 39-49). */
function byNewest(a: NoteView, b: NoteView): number {
  return b.createdAt.localeCompare(a.createdAt) || a.id - b.id;
}

/** Every note of one week (/courses/:courseId/notes/:offeringId/weeks/:week). */
export default function WeekNotesPage() {
  const params = useParams();
  const week = params.week ?? "";
  const { state, reload } = useApiData<WeekNotes>(
    courseApiUrl(
      params.courseId ?? "",
      `/notes/weeks/${encodeURIComponent(week)}`,
      params.offeringId,
    ),
  );
  usePageTitle(
    state.status === "success"
      ? `Week ${state.data.week.weekNumber} · ${state.data.course.code}`
      : "Week notes",
  );

  // After an upload, the upload page leaves a thank-you message and the newest note is shown
  // first, so the student sees theirs at the top.
  const [notice, setNotice] = useState(readFlash);
  const [sort, setSort] = useState<SortOrder>(notice === null ? "top" : "new");
  useEffect(() => {
    clearFlash();
  }, []);

  // Links from Home, profiles and search end in #note-7: move to that note once it is shown.
  const loaded = state.status === "success";
  useEffect(() => {
    if (loaded) {
      focusLinkedPost();
    }
  }, [loaded]);

  if (state.status === "loading") {
    return <p className="loading">Loading…</p>;
  }
  if (state.status === "error") {
    return <LoadProblem error={state.error} httpStatus={state.httpStatus} onRetry={reload} />;
  }

  const data = state.data;
  const selected = data.selected;
  if (selected === null) {
    return null;
  }
  const weekNumber = data.week.weekNumber;
  const notes = sort === "top" ? data.week.notes : data.week.notes.slice().sort(byNewest);
  const topId = data.week.notes.length > 0 ? data.week.notes[0].id : null;

  function removed(message: string) {
    setNotice(message);
    reload();
  }

  return (
    <>
      <CourseHeader context={data} section="notes" />

      <section aria-labelledby="week-heading">
        <Link to={coursePath(data.course.id, "notes", selected.id)} className={styles.back}>
          <Icon name="arrow-left-accent" size={16} /> All weeks
        </Link>
        <h2 id="week-heading" className={styles.heading}>
          Week {weekNumber}
        </h2>
        <p className={styles.count}>{pluralize(data.week.notes.length, "submission")}</p>

        <div className={`button-row ${styles.tools}`}>
          {data.week.notes.length > 1 ? (
            <ToggleGroup
              label="Sort submissions"
              options={[
                { value: "top", label: "Most votes" },
                { value: "new", label: "Newest" },
              ]}
              value={sort}
              onChange={(value) => setSort(value === "new" ? "new" : "top")}
            />
          ) : null}
          <Link to={uploadPath(data.course.id, selected.id, weekNumber)} className="button">
            <Icon name="upload-on-primary" size={18} /> Upload to week {weekNumber}
          </Link>
        </div>

        {notice !== null ? (
          <div className="alert alert-success" role="status">
            <Icon name="check" size={18} /> {notice}
          </div>
        ) : null}

        {notes.length === 0 ? (
          <div className="empty-state">
            <h2>No notes for this week yet</h2>
            <p>Be the first to share notes for this week.</p>
            <Link to={uploadPath(data.course.id, selected.id, weekNumber)} className="button">
              Upload notes
            </Link>
          </div>
        ) : (
          <ol className={styles.list}>
            {notes.map((note) => (
              <li key={note.id}>
                <NoteItem note={note} isTop={note.id === topId} onRemoved={removed} />
              </li>
            ))}
          </ol>
        )}
      </section>
    </>
  );
}
