import type { ReactNode } from "react";
import { Link } from "react-router";
import { coursePath, type CourseSection } from "../paths.ts";
import type { CourseContext } from "../types.ts";
import FollowButton from "./FollowButton.tsx";
import Icon from "./Icon.tsx";
import styles from "./CourseHeader.module.css";

const SECTIONS: { id: CourseSection; label: string }[] = [
  { id: "notes", label: "Study notes" },
  { id: "qa", label: "Course Q&A" },
];

/**
 * Course title, the page's actions with the Follow button (D-40), the Study notes / Course Q&A
 * switch and the semester switch (D-38).
 * Switching keeps the course and the semester; a past semester gets a notice (D-19).
 * semesterPath builds the semester links when a page has its own (the Q&A tabs keep the tab).
 */
export default function CourseHeader({
  context,
  section,
  actions,
  semesterPath,
}: {
  context: CourseContext;
  section: CourseSection;
  actions?: ReactNode;
  semesterPath?: (offeringId: number) => string;
}) {
  const course = context.course;
  const selected = context.selected;

  return (
    <header className={styles.header}>
      <nav aria-label="Breadcrumb" className={styles.breadcrumb}>
        <ol>
          <li>
            <Link to="/courses">Courses</Link>
          </li>
          <li aria-hidden="true">/</li>
          <li aria-current="page">{course.code}</li>
        </ol>
      </nav>

      <p className={`text-accent ${styles.code}`}>{course.code}</p>
      <h1 className={styles.title}>{course.title}</h1>
      {selected ? (
        <p className={styles.meta}>
          {selected.instructorNames.length > 0
            ? selected.instructorNames.join(", ")
            : "Instructor not listed"}{" "}
          · {selected.label}
        </p>
      ) : null}
      <div className={`button-row ${styles.actions}`}>
        {actions}
        <FollowButton
          key={course.id}
          courseId={course.id}
          courseName={`${course.code} ${course.title}`}
          following={course.following}
        />
      </div>

      <nav aria-label="Course sections" className={styles.sections}>
        <ul className={styles.tabs}>
          {SECTIONS.map((item) => (
            <li key={item.id}>
              <Link
                to={coursePath(course.id, item.id, selected ? selected.id : null)}
                aria-current={item.id === section ? "page" : undefined}
                className={item.id === section ? `${styles.tab} ${styles.tabCurrent}` : styles.tab}
              >
                {item.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      {context.offerings.length > 0 ? (
        <nav aria-label="Semester" className={styles.semesters}>
          <ul>
            {context.offerings.map((offering) => {
              const current = selected !== null && offering.id === selected.id;
              return (
                <li key={offering.id}>
                  <Link
                    to={
                      semesterPath
                        ? semesterPath(offering.id)
                        : coursePath(course.id, section, offering.id)
                    }
                    aria-current={current ? "true" : undefined}
                    className={current ? `${styles.pill} ${styles.pillCurrent}` : styles.pill}
                  >
                    {offering.label}
                    {offering.status === "current" ? (
                      <span className={styles.pillNote}> (current)</span>
                    ) : null}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      ) : null}

      {selected && selected.status !== "current" ? (
        <div className={`alert ${styles.notice}`}>
          <Icon name="history" size={18} className={styles.noticeIcon} />
          <p className="alert-title">
            {selected.status === "past"
              ? `You're viewing ${selected.label}, a past semester.`
              : `${selected.label} hasn't started yet.`}
          </p>
          <p>
            {selected.status === "past"
              ? "Content from earlier semesters stays available, but the course, instructors and assessments may have changed since."
              : section === "notes"
                ? "Notes for this semester will appear once teaching starts."
                : "Difficulty ratings for this semester open once teaching starts."}
          </p>
        </div>
      ) : null}
    </header>
  );
}
