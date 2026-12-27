import type { ReactNode } from "react";
import { Link } from "react-router";
import { askPath, qaPath, type QaTab } from "../paths.ts";
import type { CourseContext } from "../types.ts";
import CourseHeader from "./CourseHeader.tsx";
import Icon from "./Icon.tsx";
import QaTabs from "./QaTabs.tsx";

/**
 * The frame of every Course Q&A page: the course header with "Ask a question", and the
 * Overview / FAQ / Discussion tabs. Switching semesters keeps the tab.
 */
export default function QaShell({
  context,
  tab,
  children,
}: {
  context: CourseContext;
  tab: QaTab;
  children: ReactNode;
}) {
  const course = context.course;
  const selected = context.selected;
  return (
    <>
      <CourseHeader
        context={context}
        section="qa"
        semesterPath={(offeringId) => qaPath(course.id, offeringId, tab)}
        actions={
          selected !== null ? (
            <Link to={askPath(course.id, selected.id)} className="button">
              <Icon name="message-circle-plus-on-primary" size={18} /> Ask a question
            </Link>
          ) : null
        }
      />
      {selected !== null ? (
        <QaTabs courseId={course.id} offeringId={selected.id} current={tab} />
      ) : null}
      {children}
    </>
  );
}
