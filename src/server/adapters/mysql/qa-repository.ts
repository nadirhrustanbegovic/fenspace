import "server-only";
import type { ContentVisibility } from "@/domain/notes";
import type { Answer, Question, QuestionKind, Reply } from "@/domain/qa";
import type {
  AnswerPatch,
  NewAnswer,
  NewQuestion,
  NewReply,
  QaRepository,
  QuestionPatch,
  ReplyPatch,
} from "@/server/ports";
import type { Db } from "./db";
import { fromDbId, fromNullableDbId, toDbId, toDbIds } from "./mapping";

export interface QuestionRow {
  question_id: number;
  course_id: number;
  offering_id: number | null;
  kind: QuestionKind;
  student_id: number;
  question: string | null;
  details: string | null;
  accepted_answer_id: number | null;
  accepted_at: Date | null;
  locked_at: Date | null;
  locked_by: number | null;
  promoted_at: Date | null;
  promoted_by: number | null;
  visibility: ContentVisibility;
  created_at: Date | null;
  updated_at: Date | null;
}

export interface AnswerRow {
  answer_id: number;
  question_id: number;
  student_id: number;
  answer_text: string | null;
  offering_id: number | null;
  visibility: ContentVisibility;
  created_at: Date | null;
  updated_at: Date | null;
}

interface ReplyRow {
  reply_id: number;
  answer_id: number;
  student_id: number;
  reply_text: string;
  visibility: ContentVisibility;
  created_at: Date;
  updated_at: Date | null;
}

export const SELECT_QUESTIONS =
  "SELECT question_id, course_id, offering_id, kind, student_id, question, details, " +
  "accepted_answer_id, accepted_at, locked_at, locked_by, promoted_at, promoted_by, visibility, " +
  "created_at, updated_at " +
  "FROM questions WHERE course_id IS NOT NULL";
const SELECT_ANSWERS =
  "SELECT answer_id, question_id, student_id, answer_text, offering_id, visibility, created_at, " +
  "updated_at FROM answers";
const SELECT_REPLIES =
  "SELECT reply_id, answer_id, student_id, reply_text, visibility, created_at, updated_at " +
  "FROM replies";

/** How each patchable field is stored. Column names come only from these constant maps. */
const QUESTION_COLUMNS: Record<keyof QuestionPatch, string> = {
  title: "question",
  body: "details",
  kind: "kind",
  acceptedAnswerId: "accepted_answer_id",
  acceptedAt: "accepted_at",
  lockedAt: "locked_at",
  lockedById: "locked_by",
  promotedAt: "promoted_at",
  promotedById: "promoted_by",
  visibility: "visibility",
  updatedAt: "updated_at",
};
const ANSWER_COLUMNS: Record<keyof AnswerPatch, string> = {
  body: "answer_text",
  visibility: "visibility",
  updatedAt: "updated_at",
};
const REPLY_COLUMNS: Record<keyof ReplyPatch, string> = {
  body: "reply_text",
  visibility: "visibility",
  updatedAt: "updated_at",
};
/** Patch fields holding IDs, stored as INT foreign keys. */
const ID_FIELDS = new Set(["acceptedAnswerId", "promotedById", "lockedById"]);

/**
 * Course Q&A: `questions` (FAQ entries and discussion questions; the `question` column is
 * the title, `details` the optional text), `answers` and `replies`.
 */
export class MysqlQaRepository implements QaRepository {
  constructor(private readonly db: Db) {}

  async getQuestion(id: string): Promise<Question | null> {
    const questionId = toDbId(id);
    if (questionId === null) return null;
    const [row] = await this.db.select<QuestionRow>(`${SELECT_QUESTIONS} AND question_id = ?`, [
      questionId,
    ]);
    return row ? toQuestion(row) : null;
  }

  async listQuestions(courseId: string, kind: QuestionKind): Promise<Question[]> {
    const id = toDbId(courseId);
    if (id === null) return [];
    const rows = await this.db.select<QuestionRow>(
      `${SELECT_QUESTIONS} AND course_id = ? AND kind = ? AND visibility = 'visible' ORDER BY question_id`,
      [id, kind],
    );
    return rows.map(toQuestion);
  }

  async createQuestion(input: NewQuestion): Promise<Question> {
    const courseId = toDbId(input.courseId);
    const studentId = toDbId(input.authorId);
    const offeringId = input.offeringId === null ? null : toDbId(input.offeringId);
    if (
      courseId === null ||
      studentId === null ||
      (input.offeringId !== null && offeringId === null)
    ) {
      throw new Error("A question needs a valid course, author and (optional) offering.");
    }
    const result = await this.db.run(
      "INSERT INTO questions (note_id, course_id, offering_id, kind, student_id, question, details, " +
        "visibility, created_at, updated_at) VALUES (NULL, ?, ?, ?, ?, ?, ?, 'visible', ?, ?)",
      [
        courseId,
        offeringId,
        input.kind,
        studentId,
        input.title,
        input.body,
        input.createdAt,
        input.createdAt,
      ],
    );
    return this.readBack(this.getQuestion(fromDbId(result.insertId)));
  }

  async updateQuestion(id: string, patch: QuestionPatch): Promise<Question | null> {
    const questionId = toDbId(id);
    if (questionId === null) return null;
    await this.update("questions", "question_id", questionId, QUESTION_COLUMNS, patch);
    return this.getQuestion(id);
  }

  async getAnswer(id: string): Promise<Answer | null> {
    const answerId = toDbId(id);
    if (answerId === null) return null;
    const [row] = await this.db.select<AnswerRow>(`${SELECT_ANSWERS} WHERE answer_id = ?`, [
      answerId,
    ]);
    return row ? toAnswer(row) : null;
  }

  async listAnswers(questionIds: readonly string[]): Promise<Answer[]> {
    const ids = toDbIds(questionIds);
    if (ids.length === 0) return [];
    // Removed answers are included: they stay as placeholders while replies to them exist.
    const rows = await this.db.select<AnswerRow>(
      `${SELECT_ANSWERS} WHERE question_id IN (?) AND visibility <> 'hidden' ORDER BY answer_id`,
      [ids],
    );
    return rows.map(toAnswer);
  }

  async countVisibleAnswers(questionIds: readonly string[]): Promise<Map<string, number>> {
    const ids = toDbIds(questionIds);
    if (ids.length === 0) return new Map();
    const rows = await this.db.select<{ question_id: number; total: number }>(
      "SELECT question_id, COUNT(*) AS total FROM answers " +
        "WHERE question_id IN (?) AND visibility = 'visible' GROUP BY question_id",
      [ids],
    );
    return new Map(rows.map((row) => [fromDbId(row.question_id), Number(row.total)]));
  }

  async createAnswer(input: NewAnswer): Promise<Answer> {
    const questionId = toDbId(input.questionId);
    const studentId = toDbId(input.authorId);
    const offeringId = input.offeringId === null ? null : toDbId(input.offeringId);
    if (
      questionId === null ||
      studentId === null ||
      (input.offeringId !== null && offeringId === null)
    ) {
      throw new Error("An answer needs a valid question, author and (optional) offering.");
    }
    const result = await this.db.run(
      "INSERT INTO answers (question_id, student_id, answer_text, offering_id, visibility, " +
        "created_at, updated_at) VALUES (?, ?, ?, ?, 'visible', ?, ?)",
      [questionId, studentId, input.body, offeringId, input.createdAt, input.createdAt],
    );
    return this.readBack(this.getAnswer(fromDbId(result.insertId)));
  }

  async updateAnswer(id: string, patch: AnswerPatch): Promise<Answer | null> {
    const answerId = toDbId(id);
    if (answerId === null) return null;
    await this.update("answers", "answer_id", answerId, ANSWER_COLUMNS, patch);
    return this.getAnswer(id);
  }

  async getReply(id: string): Promise<Reply | null> {
    const replyId = toDbId(id);
    if (replyId === null) return null;
    const [row] = await this.db.select<ReplyRow>(`${SELECT_REPLIES} WHERE reply_id = ?`, [replyId]);
    return row ? toReply(row) : null;
  }

  async listReplies(answerIds: readonly string[]): Promise<Reply[]> {
    const ids = toDbIds(answerIds);
    if (ids.length === 0) return [];
    const rows = await this.db.select<ReplyRow>(
      `${SELECT_REPLIES} WHERE answer_id IN (?) AND visibility = 'visible' ORDER BY reply_id`,
      [ids],
    );
    return rows.map(toReply);
  }

  async createReply(input: NewReply): Promise<Reply> {
    const answerId = toDbId(input.answerId);
    const studentId = toDbId(input.authorId);
    if (answerId === null || studentId === null) {
      throw new Error("A reply needs a valid answer and author.");
    }
    const result = await this.db.run(
      "INSERT INTO replies (answer_id, student_id, reply_text, visibility, created_at, updated_at) " +
        "VALUES (?, ?, ?, 'visible', ?, ?)",
      [answerId, studentId, input.body, input.createdAt, input.createdAt],
    );
    return this.readBack(this.getReply(fromDbId(result.insertId)));
  }

  async updateReply(id: string, patch: ReplyPatch): Promise<Reply | null> {
    const replyId = toDbId(id);
    if (replyId === null) return null;
    await this.update("replies", "reply_id", replyId, REPLY_COLUMNS, patch);
    return this.getReply(id);
  }

  /** UPDATE with only the fields present in the patch; names come from the column maps. */
  private async update<P extends object>(
    table: string,
    idColumn: string,
    id: number,
    columns: Record<keyof P, string>,
    patch: P,
  ): Promise<void> {
    const assignments: string[] = [];
    const values: unknown[] = [];
    for (const [field, value] of Object.entries(patch)) {
      const column = columns[field as keyof P];
      if (!column || value === undefined) continue;
      assignments.push(`${column} = ?`);
      values.push(ID_FIELDS.has(field) ? toForeignKey(value) : value);
    }
    if (assignments.length === 0) return;
    await this.db.run(`UPDATE ${table} SET ${assignments.join(", ")} WHERE ${idColumn} = ?`, [
      ...values,
      id,
    ]);
  }

  private async readBack<T>(read: Promise<T | null>): Promise<T> {
    const item = await read;
    if (!item) throw new Error("A new Q&A row could not be read back.");
    return item;
  }
}

function toForeignKey(value: unknown): number | null {
  if (value === null) return null;
  const id = typeof value === "string" ? toDbId(value) : null;
  if (id === null) throw new Error(`Invalid ID: ${String(value)}`);
  return id;
}

export function toQuestion(row: QuestionRow): Question {
  const createdAt = row.created_at ?? new Date(0);
  return {
    id: fromDbId(row.question_id),
    courseId: fromDbId(row.course_id),
    offeringId: fromNullableDbId(row.offering_id),
    kind: row.kind,
    authorId: fromDbId(row.student_id),
    title: row.question ?? "",
    body: row.details,
    acceptedAnswerId: fromNullableDbId(row.accepted_answer_id),
    acceptedAt: row.accepted_at,
    lockedAt: row.locked_at,
    lockedById: fromNullableDbId(row.locked_by),
    promotedAt: row.promoted_at,
    promotedById: fromNullableDbId(row.promoted_by),
    visibility: row.visibility,
    createdAt,
    updatedAt: row.updated_at ?? createdAt,
  };
}

export function toAnswer(row: AnswerRow): Answer {
  const createdAt = row.created_at ?? new Date(0);
  return {
    id: fromDbId(row.answer_id),
    questionId: fromDbId(row.question_id),
    authorId: fromDbId(row.student_id),
    body: row.answer_text ?? "",
    offeringId: fromNullableDbId(row.offering_id),
    visibility: row.visibility,
    createdAt,
    updatedAt: row.updated_at ?? createdAt,
  };
}

function toReply(row: ReplyRow): Reply {
  return {
    id: fromDbId(row.reply_id),
    answerId: fromDbId(row.answer_id),
    authorId: fromDbId(row.student_id),
    body: row.reply_text,
    visibility: row.visibility,
    createdAt: row.created_at,
    updatedAt: row.updated_at ?? row.created_at,
  };
}
