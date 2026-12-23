import "server-only";
import type { UserId } from "@/domain/identity";
import type { FollowRepository } from "@/server/ports";
import type { Db } from "./db";
import { fromDbId, toDbId } from "./mapping";

/** `course_follows`: one row per student and course (primary key). */
export class MysqlFollowRepository implements FollowRepository {
  constructor(private readonly db: Db) {}

  async listFollowedCourseIds(userId: UserId): Promise<string[]> {
    const studentId = toDbId(userId);
    if (studentId === null) return [];
    const rows = await this.db.select<{ course_id: number }>(
      "SELECT course_id FROM course_follows WHERE student_id = ? ORDER BY created_at, course_id",
      [studentId],
    );
    return rows.map((row) => fromDbId(row.course_id));
  }

  async setFollow(input: {
    userId: UserId;
    courseId: string;
    on: boolean;
    at: Date;
  }): Promise<void> {
    const studentId = toDbId(input.userId);
    const courseId = toDbId(input.courseId);
    if (studentId === null || courseId === null) throw new Error("Invalid follow.");
    if (input.on) {
      await this.db.run(
        "INSERT IGNORE INTO course_follows (student_id, course_id, created_at) VALUES (?, ?, ?)",
        [studentId, courseId, input.at],
      );
    } else {
      await this.db.run("DELETE FROM course_follows WHERE student_id = ? AND course_id = ?", [
        studentId,
        courseId,
      ]);
    }
  }
}
