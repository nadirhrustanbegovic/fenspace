import "server-only";
import { randomUUID } from "node:crypto";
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
import { clone, type MockStore } from "./store";

export class MockQaRepository implements QaRepository {
  constructor(private readonly store: MockStore) {}

  async getQuestion(id: string): Promise<Question | null> {
    const question = this.store.questions.get(id);
    return question ? clone(question) : null;
  }

  async listQuestions(courseId: string, kind: QuestionKind): Promise<Question[]> {
    return [...this.store.questions.values()]
      .filter(
        (question) =>
          question.courseId === courseId &&
          question.kind === kind &&
          question.visibility === "visible",
      )
      .map(clone);
  }

  async createQuestion(input: NewQuestion): Promise<Question> {
    const question: Question = {
      ...clone(input),
      id: `q_${randomUUID()}`,
      acceptedAnswerId: null,
      acceptedAt: null,
      lockedAt: null,
      lockedById: null,
      promotedAt: null,
      promotedById: null,
      visibility: "visible",
      updatedAt: input.createdAt,
    };
    this.store.questions.set(question.id, question);
    return clone(question);
  }

  async updateQuestion(id: string, patch: QuestionPatch): Promise<Question | null> {
    const question = this.store.questions.get(id);
    if (!question) return null;
    Object.assign(question, clone(patch));
    return clone(question);
  }

  async getAnswer(id: string): Promise<Answer | null> {
    const answer = this.store.answers.get(id);
    return answer ? clone(answer) : null;
  }

  async listAnswers(questionIds: readonly string[]): Promise<Answer[]> {
    const wanted = new Set(questionIds);
    return [...this.store.answers.values()]
      .filter((answer) => wanted.has(answer.questionId) && answer.visibility !== "hidden")
      .map(clone);
  }

  async countVisibleAnswers(questionIds: readonly string[]): Promise<Map<string, number>> {
    const wanted = new Set(questionIds);
    const counts = new Map<string, number>();
    for (const answer of this.store.answers.values()) {
      if (wanted.has(answer.questionId) && answer.visibility === "visible") {
        counts.set(answer.questionId, (counts.get(answer.questionId) ?? 0) + 1);
      }
    }
    return counts;
  }

  async createAnswer(input: NewAnswer): Promise<Answer> {
    const answer: Answer = {
      ...clone(input),
      id: `a_${randomUUID()}`,
      visibility: "visible",
      updatedAt: input.createdAt,
    };
    this.store.answers.set(answer.id, answer);
    return clone(answer);
  }

  async updateAnswer(id: string, patch: AnswerPatch): Promise<Answer | null> {
    const answer = this.store.answers.get(id);
    if (!answer) return null;
    Object.assign(answer, clone(patch));
    return clone(answer);
  }

  async getReply(id: string): Promise<Reply | null> {
    const reply = this.store.replies.get(id);
    return reply ? clone(reply) : null;
  }

  async listReplies(answerIds: readonly string[]): Promise<Reply[]> {
    const wanted = new Set(answerIds);
    return [...this.store.replies.values()]
      .filter((reply) => wanted.has(reply.answerId) && reply.visibility === "visible")
      .map(clone);
  }

  async createReply(input: NewReply): Promise<Reply> {
    const reply: Reply = {
      ...clone(input),
      id: `r_${randomUUID()}`,
      visibility: "visible",
      updatedAt: input.createdAt,
    };
    this.store.replies.set(reply.id, reply);
    return clone(reply);
  }

  async updateReply(id: string, patch: ReplyPatch): Promise<Reply | null> {
    const reply = this.store.replies.get(id);
    if (!reply) return null;
    Object.assign(reply, clone(patch));
    return clone(reply);
  }
}
