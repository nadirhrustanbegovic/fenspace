// Following courses (D-40): students follow the courses they're taking. Home lists those
// courses with the new notes, questions and answers in them.

import type { Catalog } from "./catalog.ts";
import type { Db } from "./database.ts";

type FollowRow = { follow_id: number; course_id: number };

/** The courses the student follows that are still in the catalog. */
export function followedCourseIds(db: Db, catalog: Catalog, studentId: number): number[] {
  const rows = db
    .prepare("SELECT follow_id, course_id FROM course_follows WHERE student_id = ?")
    .all(studentId) as FollowRow[];
  const ids: number[] = [];
  rows.forEach((row) => {
    if (catalog.courseById[row.course_id] && ids.indexOf(row.course_id) === -1) {
      ids.push(row.course_id);
    }
  });
  return ids;
}

function followRow(db: Db, studentId: number, courseId: number): FollowRow | undefined {
  return db
    .prepare(
      "SELECT follow_id, course_id FROM course_follows WHERE student_id = ? AND course_id = ?",
    )
    .get(studentId, courseId) as FollowRow | undefined;
}

export function isFollowing(db: Db, studentId: number, courseId: number): boolean {
  return followRow(db, studentId, courseId) !== undefined;
}

/** Follows or unfollows. Following twice, or unfollowing a course not followed, changes nothing. */
export function setFollowing(
  db: Db,
  studentId: number,
  courseId: number,
  following: boolean,
  now: Date,
): void {
  const existing = followRow(db, studentId, courseId);
  if (following && existing === undefined) {
    db.prepare(
      "INSERT INTO course_follows (student_id, course_id, created_at) VALUES (?, ?, ?)",
    ).run(studentId, courseId, now.toISOString());
  }
  if (!following && existing !== undefined) {
    db.prepare("DELETE FROM course_follows WHERE student_id = ? AND course_id = ?").run(
      studentId,
      courseId,
    );
  }
}
