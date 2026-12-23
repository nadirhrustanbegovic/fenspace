import "server-only";
import type { Note } from "@/domain/notes";
import type { Answer, Question } from "@/domain/qa";
import type { SearchRepository } from "@/server/ports";
import type { Db } from "./db";
import { likePatterns } from "./mapping";
import { SELECT_NOTES, toNote, type NoteRow } from "./note-repository";
import {
  SELECT_QUESTIONS,
  toAnswer,
  toQuestion,
  type AnswerRow,
  type QuestionRow,
} from "./qa-repository";

/**
 * Word search with LIKE: the content is small and LIKE also finds short words such as "OS"
 * or "C++" that a full-text index would skip. The column collation (utf8mb4_0900_ai_ci)
 * ignores case and accents.
 */
export class MysqlSearchRepository implements SearchRepository {
  constructor(private readonly db: Db) {}

  async searchNotes(words: readonly string[], limit: number): Promise<Note[]> {
    if (words.length === 0) return [];
    const conditions = words
      .map(() => "CONCAT_WS(' ', n.title, n.description) LIKE ?")
      .join(" AND ");
    const rows = await this.db.select<NoteRow>(
      `${SELECT_NOTES} AND n.visibility = 'visible' AND ${conditions} ` +
        "ORDER BY n.upload_date DESC, n.note_id DESC LIMIT ?",
      [...likePatterns(words), limit],
    );
    return rows.map(toNote);
  }

  async searchQuestions(words: readonly string[], limit: number): Promise<Question[]> {
    if (words.length === 0) return [];
    const conditions = words.map(() => "CONCAT_WS(' ', question, details) LIKE ?").join(" AND ");
    const rows = await this.db.select<QuestionRow>(
      `${SELECT_QUESTIONS} AND visibility = 'visible' AND ${conditions} ` +
        "ORDER BY created_at DESC, question_id DESC LIMIT ?",
      [...likePatterns(words), limit],
    );
    return rows.map(toQuestion);
  }

  async searchAnswers(words: readonly string[], limit: number): Promise<Answer[]> {
    if (words.length === 0) return [];
    const conditions = words.map(() => "a.answer_text LIKE ?").join(" AND ");
    const rows = await this.db.select<AnswerRow>(
      "SELECT a.answer_id, a.question_id, a.student_id, a.answer_text, a.offering_id, a.visibility, " +
        "a.created_at, a.updated_at FROM answers AS a JOIN questions AS q ON q.question_id = a.question_id " +
        `WHERE a.visibility = 'visible' AND q.visibility = 'visible' AND q.course_id IS NOT NULL AND ${conditions} ` +
        "ORDER BY a.created_at DESC, a.answer_id DESC LIMIT ?",
      [...likePatterns(words), limit],
    );
    return rows.map(toAnswer);
  }
}
