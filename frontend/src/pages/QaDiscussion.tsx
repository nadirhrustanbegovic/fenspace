import { useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import Icon from "../components/Icon.tsx";
import LoadProblem from "../components/LoadProblem.tsx";
import Pagination from "../components/Pagination.tsx";
import QaShell from "../components/QaShell.tsx";
import QuestionSummary from "../components/QuestionSummary.tsx";
import ToggleGroup from "../components/ToggleGroup.tsx";
import { clearFlash, readFlash } from "../flash.ts";
import { pluralize } from "../format.ts";
import { useApiData } from "../hooks/useApiData.ts";
import { usePageTitle } from "../hooks/usePageTitle.ts";
import { askPath, courseApiUrl } from "../paths.ts";
import { readSession, writeSession } from "../storage.ts";
import type { CourseDiscussion, DiscussionSort } from "../types.ts";
import styles from "./QaPages.module.css";

const SORTS: { value: DiscussionSort; label: string }[] = [
  { value: "latest", label: "Latest" },
  { value: "popular", label: "Most votes" },
  { value: "unanswered", label: "Unanswered" },
];

function toSort(value: string | null): DiscussionSort {
  const found = SORTS.find((sort) => sort.value === value);
  return found ? found.value : "latest";
}

/**
 * The course's open discussion (/courses/:courseId/qa/:offeringId/discussion). The order and
 * page are kept for the tab, so coming back from a question returns to the same place.
 */
export default function QaDiscussion() {
  const params = useParams();
  const courseId = params.courseId ?? "";
  const storageKey = `fenspace-discussion-${courseId}`;
  const stored = (readSession(storageKey) ?? "").split(":");
  const [sort, setSort] = useState<DiscussionSort>(toSort(stored[0]));
  const [page, setPage] = useState(Number(stored[1]) > 0 ? Number(stored[1]) : 1);
  const { state, reload, updating } = useApiData<CourseDiscussion>(
    courseApiUrl(courseId, "/discussion", params.offeringId, `sort=${sort}&page=${page}`),
    true,
  );
  usePageTitle(
    state.status === "success" ? `Discussion · ${state.data.course.code}` : "Course Q&A",
  );
  // "Your question was removed." from the question page.
  const [notice] = useState(readFlash);
  useEffect(() => {
    clearFlash();
  }, []);

  function show(nextSort: DiscussionSort, nextPage: number) {
    setSort(nextSort);
    setPage(nextPage);
    writeSession(storageKey, `${nextSort}:${nextPage}`);
  }

  if (state.status === "loading") {
    return <p className="loading">Loading…</p>;
  }
  if (state.status === "error") {
    return <LoadProblem error={state.error} httpStatus={state.httpStatus} onRetry={reload} />;
  }

  const data = state.data;
  const discussion = data.discussion;
  const selected = data.selected;

  let empty: { title: string; text: string } | null = null;
  if (discussion.items.length === 0) {
    empty =
      discussion.sort === "unanswered"
        ? { title: "No unanswered questions", text: "Every question here has at least one answer." }
        : {
            title: "No questions yet",
            text: "Ask about lectures, assignments or exams. Other students can answer.",
          };
  }

  return (
    <QaShell context={data} tab="discussion">
      <h2 className={styles.heading}>Discussion</h2>
      <p className={styles.intro}>Questions and answers from students taking {data.course.code}.</p>

      {notice !== null ? (
        <div className="alert alert-success" role="status">
          <Icon name="check" size={18} /> {notice}
        </div>
      ) : null}

      <div className={styles.tools}>
        <ToggleGroup
          label="Show questions"
          options={SORTS}
          value={sort}
          onChange={(value) => show(toSort(value), 1)}
        />
        <span className={styles.count} aria-live="polite">
          {updating ? "Loading…" : pluralize(discussion.total, "question")}
        </span>
      </div>

      {empty !== null ? (
        <div className="empty-state">
          <h2>{empty.title}</h2>
          <p>{empty.text}</p>
          {selected !== null && discussion.sort !== "unanswered" ? (
            <Link to={askPath(data.course.id, selected.id)} className="button">
              <Icon name="message-circle-plus-on-primary" size={18} /> Ask a question
            </Link>
          ) : null}
        </div>
      ) : (
        <ol className={styles.list}>
          {discussion.items.map((item) => (
            <li key={item.id}>
              <QuestionSummary item={item} />
            </li>
          ))}
        </ol>
      )}

      <Pagination
        page={discussion.page}
        pageCount={discussion.pageCount}
        onChange={(next) => show(sort, next)}
      />
    </QaShell>
  );
}
