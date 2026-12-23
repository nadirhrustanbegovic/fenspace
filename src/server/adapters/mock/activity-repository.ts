import "server-only";
import type { UserId } from "@/domain/identity";
import type { Answer, Question } from "@/domain/qa";
import type { ActivityRepository, CourseActivity, PersonalActivity } from "@/server/ports";
import type { MockStore } from "./store";

const newestFirst = (a: { at: Date; id: string }, b: { at: Date; id: string }) =>
  b.at.getTime() - a.at.getTime() || b.id.localeCompare(a.id);

export class MockActivityRepository implements ActivityRepository {
  constructor(private readonly store: MockStore) {}

  async listCourseActivity(
    courseIds: readonly string[],
    options: { limit: number; excludeAuthorId: UserId },
  ): Promise<CourseActivity[]> {
    const wanted = new Set(courseIds);
    const items: CourseActivity[] = [];
    for (const note of this.store.notes.values()) {
      if (note.visibility !== "visible" || !wanted.has(note.courseId)) continue;
      if (note.authorId === options.excludeAuthorId) continue;
      items.push({
        kind: "note",
        id: note.id,
        courseId: note.courseId,
        offeringId: note.offeringId,
        weekId: note.weekId,
        authorId: note.authorId,
        title: note.title,
        at: note.createdAt,
      });
    }
    for (const question of this.store.questions.values()) {
      if (question.visibility !== "visible" || question.kind !== "discussion") continue;
      if (!wanted.has(question.courseId) || question.authorId === options.excludeAuthorId) continue;
      items.push({
        kind: "question",
        id: question.id,
        courseId: question.courseId,
        authorId: question.authorId,
        title: question.title,
        at: question.createdAt,
      });
    }
    for (const answer of this.store.answers.values()) {
      const question = this.visibleQuestionOf(answer);
      if (!question || !wanted.has(question.courseId)) continue;
      if (answer.authorId === options.excludeAuthorId) continue;
      items.push({
        kind: "answer",
        id: answer.id,
        questionId: question.id,
        questionTitle: question.title,
        courseId: question.courseId,
        authorId: answer.authorId,
        at: answer.createdAt,
      });
    }
    return items.sort(newestFirst).slice(0, options.limit);
  }

  async listPersonalActivity(
    userId: UserId,
    options: { limit: number },
  ): Promise<PersonalActivity[]> {
    const items: PersonalActivity[] = [];
    for (const answer of this.store.answers.values()) {
      const question = this.visibleQuestionOf(answer);
      if (!question) continue;
      if (question.authorId === userId && answer.authorId !== userId) {
        items.push({
          kind: "answer_to_question",
          id: answer.id,
          questionId: question.id,
          questionTitle: question.title,
          courseId: question.courseId,
          actorId: answer.authorId,
          at: answer.createdAt,
        });
      }
      if (
        answer.authorId === userId &&
        question.acceptedAnswerId === answer.id &&
        question.acceptedAt &&
        question.authorId !== userId
      ) {
        items.push({
          kind: "answer_accepted",
          id: `${question.id}:${answer.id}`,
          questionId: question.id,
          questionTitle: question.title,
          courseId: question.courseId,
          actorId: question.authorId,
          at: question.acceptedAt,
        });
      }
    }
    for (const reply of this.store.replies.values()) {
      if (reply.visibility !== "visible" || reply.authorId === userId) continue;
      const answer = this.store.answers.get(reply.answerId);
      const question = answer ? this.visibleQuestionOf(answer) : null;
      if (!answer || !question || answer.authorId !== userId) continue;
      items.push({
        kind: "reply_to_answer",
        id: reply.id,
        questionId: question.id,
        questionTitle: question.title,
        courseId: question.courseId,
        actorId: reply.authorId,
        at: reply.createdAt,
      });
    }
    return items.sort(newestFirst).slice(0, options.limit);
  }

  async getSeenAt(userId: UserId): Promise<Date | null> {
    const seen = this.store.activitySeen.get(userId);
    return seen ? new Date(seen) : null;
  }

  async setSeenAt(userId: UserId, at: Date): Promise<void> {
    this.store.activitySeen.set(userId, new Date(at));
  }

  /** The answer's question, if both are visible. */
  private visibleQuestionOf(answer: Answer): Question | null {
    if (answer.visibility !== "visible") return null;
    const question = this.store.questions.get(answer.questionId);
    return question?.visibility === "visible" ? question : null;
  }
}
