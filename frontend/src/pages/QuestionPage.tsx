import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import AnswerForm from "../components/AnswerForm.tsx";
import AnswerItem from "../components/AnswerItem.tsx";
import Icon from "../components/Icon.tsx";
import LoadProblem from "../components/LoadProblem.tsx";
import QuestionCard from "../components/QuestionCard.tsx";
import { clearFlash, readFlash, setFlash } from "../flash.ts";
import { pluralize } from "../format.ts";
import { useApiData } from "../hooks/useApiData.ts";
import { usePageTitle } from "../hooks/usePageTitle.ts";
import { coursePath, focusLinkedPost, qaPath } from "../paths.ts";
import type { ThreadView } from "../types.ts";
import styles from "./QuestionPage.module.css";

/** A question with its answers and replies (/questions/:questionId). */
export default function QuestionPage() {
  const params = useParams();
  const navigate = useNavigate();
  const { state, reload } = useApiData<ThreadView>(
    `/api/questions/${encodeURIComponent(params.questionId ?? "")}`,
  );
  // "Your question was posted" from the ask page, or the result of an action on this page.
  const [notice, setNotice] = useState(readFlash);
  useEffect(() => {
    clearFlash();
  }, []);
  usePageTitle(
    state.status === "success"
      ? `${state.data.question.title} · ${state.data.course.code}`
      : "Question",
  );

  // "Add an answer" links end in #your-answer: move to the answer box once it is there.
  // Links from Home, profiles and search end in #answer-12: move to that answer.
  const loaded = state.status === "success";
  useEffect(() => {
    if (loaded && window.location.hash === "#your-answer") {
      document.getElementById("answer-body")?.focus();
    } else if (loaded) {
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
  const course = data.course;
  const question = data.question;
  const isFaq = question.kind === "faq";
  const backPath = qaPath(course.id, data.defaultOfferingId, isFaq ? "faq" : "discussion");

  function changed(message: string | null) {
    setNotice(message);
    reload();
  }

  return (
    <>
      <nav aria-label="Breadcrumb" className={styles.breadcrumb}>
        <ol>
          <li>
            <Link to="/courses">Courses</Link>
          </li>
          <li aria-hidden="true">/</li>
          <li>
            <Link to={coursePath(course.id, "qa", data.defaultOfferingId)}>{course.code}</Link>
          </li>
          <li aria-hidden="true">/</li>
          <li>
            <Link to={backPath}>{isFaq ? "FAQ" : "Discussion"}</Link>
          </li>
        </ol>
      </nav>
      <p className={styles.course}>
        {course.code} · {course.title}
      </p>

      {notice !== null ? (
        <div className="alert alert-success" role="status">
          <Icon name="check" size={18} /> {notice}
        </div>
      ) : null}

      <QuestionCard
        key={`${question.id}-${question.kind}-${question.title}-${question.details}`}
        question={question}
        onChanged={changed}
        onRemoved={(message) => {
          setFlash(message);
          navigate(backPath);
        }}
      />

      <section aria-labelledby="answers-heading">
        <h2 id="answers-heading" className={styles.heading}>
          {pluralize(question.answerCount, "answer")}
        </h2>
        {question.locked ? (
          <div className="alert alert-warning">
            <Icon name="lock" size={18} className={styles.lockIcon} /> This discussion is locked by
            a moderator. You can still read and vote, but not add answers or replies.
          </div>
        ) : null}
        {data.answers.length === 0 ? (
          <p className={styles.none}>
            No answers yet.{question.canAnswer ? " Know something that helps? Be the first." : ""}
          </p>
        ) : (
          <ol className={styles.list}>
            {data.answers.map((answer) => (
              <li key={answer.id}>
                <AnswerItem answer={answer} question={question} onChanged={changed} />
              </li>
            ))}
          </ol>
        )}
      </section>

      {question.canAnswer ? (
        <AnswerForm
          questionId={question.id}
          semesters={isFaq ? data.semesterOptions : null}
          onPosted={() => changed("Your answer was posted.")}
        />
      ) : null}
    </>
  );
}
