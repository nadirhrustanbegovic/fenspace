import { Link } from "react-router";
import { pluralize } from "../format.ts";
import { coursePath } from "../paths.ts";
import type { CourseEntry } from "../types.ts";
import FollowButton from "./FollowButton.tsx";
import styles from "./CourseRows.module.css";

/** Followed courses on Home and the profile: code, title, Notes and Q&A, and Follow. */
export default function CourseRows({ courses, label }: { courses: CourseEntry[]; label: string }) {
  return (
    <ul aria-label={label} className={`card ${styles.list}`}>
      {courses.map((course) => {
        const name = `${course.code} ${course.title}`;
        return (
          <li key={course.id} className={styles.row}>
            <p className={`text-accent ${styles.code}`}>{course.code}</p>
            <p className={styles.title}>{course.title}</p>
            <p className={styles.summary}>
              {course.latestSemester
                ? `Latest: ${course.latestSemester}`
                : "No semesters listed yet"}{" "}
              · {pluralize(course.noteCount, "note")}
            </p>
            <div className={`button-row ${styles.actions}`}>
              <Link
                to={coursePath(course.id, "notes")}
                className="button button-small"
                aria-label={`Study notes for ${name}`}
              >
                Study notes
              </Link>
              <Link
                to={coursePath(course.id, "qa")}
                className="button button-outline button-small"
                aria-label={`Course Q&A for ${name}`}
              >
                Course Q&amp;A
              </Link>
              <FollowButton courseId={course.id} courseName={name} following={course.following} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}
