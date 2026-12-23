import type { UserId } from "@/domain/identity";
import type { Answer, Question, QuestionKind, Reply } from "@/domain/qa";

export interface NewQuestion {
  courseId: string;
  offeringId: string | null;
  kind: QuestionKind;
  authorId: UserId;
  title: string;
  body: string | null;
  createdAt: Date;
}

export interface NewAnswer {
  questionId: string;
  authorId: UserId;
  body: string;
  offeringId: string | null;
  createdAt: Date;
}

export interface NewReply {
  answerId: string;
  authorId: UserId;
  body: string;
  createdAt: Date;
}

export type QuestionPatch = Partial<
  Pick<
    Question,
    | "title"
    | "body"
    | "kind"
    | "acceptedAnswerId"
    | "acceptedAt"
    | "lockedAt"
    | "lockedById"
    | "promotedAt"
    | "promotedById"
    | "visibility"
    | "updatedAt"
  >
>;
export type AnswerPatch = Partial<Pick<Answer, "body" | "visibility" | "updatedAt">>;
export type ReplyPatch = Partial<Pick<Reply, "body" | "visibility" | "updatedAt">>;

/**
 * Course Q&A content (FAQ entries, discussion questions, answers, replies). Expected to be
 * app-owned, linked to the catalog by course/offering IDs.
 */
export interface QaRepository {
  getQuestion(id: string): Promise<Question | null>;
  /** Visible questions of one kind for a course. */
  listQuestions(courseId: string, kind: QuestionKind): Promise<Question[]>;
  createQuestion(input: NewQuestion): Promise<Question>;
  updateQuestion(id: string, patch: QuestionPatch): Promise<Question | null>;

  getAnswer(id: string): Promise<Answer | null>;
  /** Answers of these questions, including removed ones (needed to keep reply threads). */
  listAnswers(questionIds: readonly string[]): Promise<Answer[]>;
  /** Visible answers per question; questions without answers are omitted. */
  countVisibleAnswers(questionIds: readonly string[]): Promise<Map<string, number>>;
  createAnswer(input: NewAnswer): Promise<Answer>;
  updateAnswer(id: string, patch: AnswerPatch): Promise<Answer | null>;

  getReply(id: string): Promise<Reply | null>;
  /** Visible replies of these answers. */
  listReplies(answerIds: readonly string[]): Promise<Reply[]>;
  createReply(input: NewReply): Promise<Reply>;
  updateReply(id: string, patch: ReplyPatch): Promise<Reply | null>;
}
