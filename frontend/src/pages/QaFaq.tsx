import { useState } from "react";
import { useParams } from "react-router";
import FaqCreateForm from "../components/FaqCreateForm.tsx";
import FaqEntryCard from "../components/FaqEntryCard.tsx";
import Icon from "../components/Icon.tsx";
import LoadProblem from "../components/LoadProblem.tsx";
import QaShell from "../components/QaShell.tsx";
import { useApiData } from "../hooks/useApiData.ts";
import { usePageTitle } from "../hooks/usePageTitle.ts";
import { courseApiUrl } from "../paths.ts";
import type { CourseFaq } from "../types.ts";
import styles from "./QaPages.module.css";

/** The course's FAQ (/courses/:courseId/qa/:offeringId/faq). */
export default function QaFaq() {
  const params = useParams();
  const { state, reload } = useApiData<CourseFaq>(
    courseApiUrl(params.courseId ?? "", "/faq", params.offeringId),
  );
  const [notice, setNotice] = useState<string | null>(null);
  usePageTitle(state.status === "success" ? `FAQ · ${state.data.course.code}` : "Course Q&A");

  if (state.status === "loading") {
    return <p className="loading">Loading…</p>;
  }
  if (state.status === "error") {
    return <LoadProblem error={state.error} httpStatus={state.httpStatus} onRetry={reload} />;
  }

  const data = state.data;
  return (
    <QaShell context={data} tab="faq">
      <h2 className={styles.heading}>Frequently asked questions</h2>
      <p className={styles.intro}>
        Recurring questions about {data.course.code}, answered by students. The most upvoted answer
        comes first; older advice shows the semester it is based on.
      </p>

      {data.canManage ? (
        <FaqCreateForm
          courseId={data.course.id}
          onCreated={() => {
            setNotice("The FAQ entry was added.");
            reload();
          }}
        />
      ) : null}
      {notice !== null ? (
        <div className="alert alert-success" role="status">
          <Icon name="check" size={18} /> {notice}
        </div>
      ) : null}

      {data.faq.length === 0 ? (
        <div className="empty-state">
          <h2>No FAQ entries yet</h2>
          <p>
            {data.canManage
              ? "Add the questions students ask every semester."
              : "Moderators add recurring questions here. Until then, ask in the discussion."}
          </p>
        </div>
      ) : (
        <ol className={styles.list}>
          {data.faq.map((entry) => (
            <li key={entry.id}>
              <FaqEntryCard
                entry={entry}
                onChanged={(message) => {
                  setNotice(message);
                  reload();
                }}
              />
            </li>
          ))}
        </ol>
      )}
    </QaShell>
  );
}
