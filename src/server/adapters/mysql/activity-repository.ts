import "server-only";
import type { UserId } from "@/domain/identity";
import type { ActivityRepository, CourseActivity, PersonalActivity } from "@/server/ports";
import type { Db } from "./db";
import { fromDbId, toDbId, toDbIds, weekId } from "./mapping";

const newestFirst = (a: { at: Date; id: string }, b: { at: Date; id: string }) =>
  b.at.getTime() - a.at.getTime() || b.id.localeCompare(a.id);

interface QaEventRow {
  id: number;
  question_id: number;
  question: string | null;
  course_id: number;
  actor_id: number;
  at: Date | null;
}

/**
 * Activity read straight from notes, questions, answers and replies (visible rows only), so
 * it can never disagree with the content. `students.activity_seen_at` holds "last seen".
 */
export class MysqlActivityRepository implements ActivityRepository {
  constructor(private readonly db: Db) {}

  async listCourseActivity(
    courseIds: readonly string[],
    options: { limit: number; excludeAuthorId: UserId },
  ): Promise<CourseActivity[]> {
    const ids = toDbIds(courseIds);
    if (ids.length === 0) return [];
    const exclude = toDbId(options.excludeAuthorId) ?? 0;
    const limit = options.limit;
    const [notes, questions, answers] = await Promise.all([
      this.db.select<{
        note_id: number;
        course_id: number;
        offering_id: number;
        week_number: number;
        student_id: number;
        title: string;
        upload_date: Date | null;
      }>(
        "SELECT n.note_id, o.course_id, n.offering_id, n.week_number, n.student_id, n.title, " +
          "n.upload_date FROM notes AS n JOIN course_offerings AS o ON o.offering_id = n.offering_id " +
          "WHERE o.course_id IN (?) AND n.visibility = 'visible' AND n.student_id <> ? " +
          "AND n.upload_date IS NOT NULL ORDER BY n.upload_date DESC, n.note_id DESC LIMIT ?",
        [ids, exclude, limit],
      ),
      this.db.select<{
        question_id: number;
        course_id: number;
        student_id: number;
        question: string | null;
        created_at: Date | null;
      }>(
        "SELECT question_id, course_id, student_id, question, created_at FROM questions " +
          "WHERE course_id IN (?) AND kind = 'discussion' AND visibility = 'visible' " +
          "AND student_id <> ? AND created_at IS NOT NULL " +
          "ORDER BY created_at DESC, question_id DESC LIMIT ?",
        [ids, exclude, limit],
      ),
      this.db.select<QaEventRow>(
        "SELECT a.answer_id AS id, a.question_id, q.question, q.course_id, a.student_id AS actor_id, " +
          "a.created_at AS at FROM answers AS a JOIN questions AS q ON q.question_id = a.question_id " +
          "WHERE q.course_id IN (?) AND q.visibility = 'visible' AND a.visibility = 'visible' " +
          "AND a.student_id <> ? AND a.created_at IS NOT NULL " +
          "ORDER BY a.created_at DESC, a.answer_id DESC LIMIT ?",
        [ids, exclude, limit],
      ),
    ]);

    const items: CourseActivity[] = [
      ...notes.flatMap((row) =>
        row.upload_date
          ? [
              {
                kind: "note" as const,
                id: fromDbId(row.note_id),
                courseId: fromDbId(row.course_id),
                offeringId: fromDbId(row.offering_id),
                weekId: weekId(fromDbId(row.offering_id), row.week_number),
                authorId: fromDbId(row.student_id),
                title: row.title,
                at: row.upload_date,
              },
            ]
          : [],
      ),
      ...questions.flatMap((row) =>
        row.created_at
          ? [
              {
                kind: "question" as const,
                id: fromDbId(row.question_id),
                courseId: fromDbId(row.course_id),
                authorId: fromDbId(row.student_id),
                title: row.question ?? "",
                at: row.created_at,
              },
            ]
          : [],
      ),
      ...answers.flatMap((row) =>
        row.at
          ? [
              {
                kind: "answer" as const,
                id: fromDbId(row.id),
                questionId: fromDbId(row.question_id),
                questionTitle: row.question ?? "",
                courseId: fromDbId(row.course_id),
                authorId: fromDbId(row.actor_id),
                at: row.at,
              },
            ]
          : [],
      ),
    ];
    return items.sort(newestFirst).slice(0, limit);
  }

  async listPersonalActivity(
    userId: UserId,
    options: { limit: number },
  ): Promise<PersonalActivity[]> {
    const studentId = toDbId(userId);
    if (studentId === null) return [];
    const limit = options.limit;
    const [answers, replies, accepted] = await Promise.all([
      this.db.select<QaEventRow>(
        "SELECT a.answer_id AS id, q.question_id, q.question, q.course_id, a.student_id AS actor_id, " +
          "a.created_at AS at FROM answers AS a JOIN questions AS q ON q.question_id = a.question_id " +
          "WHERE q.student_id = ? AND a.student_id <> ? AND q.visibility = 'visible' " +
          "AND a.visibility = 'visible' AND q.course_id IS NOT NULL AND a.created_at IS NOT NULL " +
          "ORDER BY a.created_at DESC, a.answer_id DESC LIMIT ?",
        [studentId, studentId, limit],
      ),
      this.db.select<QaEventRow>(
        "SELECT r.reply_id AS id, q.question_id, q.question, q.course_id, r.student_id AS actor_id, " +
          "r.created_at AS at FROM replies AS r JOIN answers AS a ON a.answer_id = r.answer_id " +
          "JOIN questions AS q ON q.question_id = a.question_id " +
          "WHERE a.student_id = ? AND r.student_id <> ? AND r.visibility = 'visible' " +
          "AND a.visibility = 'visible' AND q.visibility = 'visible' AND q.course_id IS NOT NULL " +
          "ORDER BY r.created_at DESC, r.reply_id DESC LIMIT ?",
        [studentId, studentId, limit],
      ),
      this.db.select<QaEventRow & { answer_id: number }>(
        "SELECT q.question_id AS id, a.answer_id, q.question_id, q.question, q.course_id, " +
          "q.student_id AS actor_id, q.accepted_at AS at FROM questions AS q " +
          "JOIN answers AS a ON a.answer_id = q.accepted_answer_id " +
          "WHERE a.student_id = ? AND q.student_id <> ? AND q.accepted_at IS NOT NULL " +
          "AND q.visibility = 'visible' AND a.visibility = 'visible' AND q.course_id IS NOT NULL " +
          "ORDER BY q.accepted_at DESC, q.question_id DESC LIMIT ?",
        [studentId, studentId, limit],
      ),
    ]);

    const toItem = (
      kind: PersonalActivity["kind"],
      row: QaEventRow,
      id: string,
    ): PersonalActivity[] =>
      row.at
        ? [
            {
              kind,
              id,
              questionId: fromDbId(row.question_id),
              questionTitle: row.question ?? "",
              courseId: fromDbId(row.course_id),
              actorId: fromDbId(row.actor_id),
              at: row.at,
            },
          ]
        : [];
    return [
      ...answers.flatMap((row) => toItem("answer_to_question", row, fromDbId(row.id))),
      ...replies.flatMap((row) => toItem("reply_to_answer", row, fromDbId(row.id))),
      ...accepted.flatMap((row) =>
        toItem("answer_accepted", row, `${fromDbId(row.id)}:${fromDbId(row.answer_id)}`),
      ),
    ]
      .sort(newestFirst)
      .slice(0, limit);
  }

  async getSeenAt(userId: UserId): Promise<Date | null> {
    const studentId = toDbId(userId);
    if (studentId === null) return null;
    const [row] = await this.db.select<{ activity_seen_at: Date | null }>(
      "SELECT activity_seen_at FROM students WHERE student_id = ?",
      [studentId],
    );
    return row?.activity_seen_at ?? null;
  }

  async setSeenAt(userId: UserId, at: Date): Promise<void> {
    const studentId = toDbId(userId);
    if (studentId === null) return;
    await this.db.run("UPDATE students SET activity_seen_at = ? WHERE student_id = ?", [
      at,
      studentId,
    ]);
  }
}
