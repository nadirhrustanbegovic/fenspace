import "server-only";
import type { UserId } from "@/domain/identity";
import type { AuthorContent, AuthorContentRepository } from "@/server/ports";
import type { Db } from "./db";
import { toDbId } from "./mapping";
import { SELECT_NOTES, toNote, type NoteRow } from "./note-repository";
import {
  SELECT_QUESTIONS,
  toAnswer,
  toQuestion,
  type AnswerRow,
  type QuestionRow,
} from "./qa-repository";

export class MysqlAuthorContentRepository implements AuthorContentRepository {
  constructor(private readonly db: Db) {}

  async listByAuthor(
    authorId: UserId,
    options: { limit: number; includeHidden: boolean },
  ): Promise<AuthorContent> {
    const studentId = toDbId(authorId);
    if (studentId === null) return { notes: [], questions: [], answers: [] };
    const shown = options.includeHidden ? ["visible", "hidden"] : ["visible"];
    const [notes, questions, answers] = await Promise.all([
      this.db.select<NoteRow>(
        `${SELECT_NOTES} AND n.student_id = ? AND n.visibility IN (?) ` +
          "ORDER BY n.upload_date DESC, n.note_id DESC LIMIT ?",
        [studentId, shown, options.limit],
      ),
      this.db.select<QuestionRow>(
        `${SELECT_QUESTIONS} AND student_id = ? AND visibility IN (?) ` +
          "ORDER BY created_at DESC, question_id DESC LIMIT ?",
        [studentId, shown, options.limit],
      ),
      this.db.select<AnswerRow>(
        "SELECT a.answer_id, a.question_id, a.student_id, a.answer_text, a.offering_id, a.visibility, " +
          "a.created_at, a.updated_at FROM answers AS a JOIN questions AS q ON q.question_id = a.question_id " +
          "WHERE a.student_id = ? AND a.visibility IN (?) AND q.visibility = 'visible' " +
          "AND q.course_id IS NOT NULL ORDER BY a.created_at DESC, a.answer_id DESC LIMIT ?",
        [studentId, shown, options.limit],
      ),
    ]);
    return {
      notes: notes.map(toNote),
      questions: questions.map(toQuestion),
      answers: answers.map(toAnswer),
    };
  }
}
