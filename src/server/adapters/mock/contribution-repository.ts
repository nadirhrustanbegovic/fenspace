import "server-only";
import type { ContributionTotals, TimeRange } from "@/domain/contributors";
import type { UserId } from "@/domain/identity";
import type { ContributionRepository, VoteTargetType } from "@/server/ports";
import type { MockStore } from "./store";

type Counter = Exclude<keyof ContributionTotals, "userId" | "lastContributionAt">;

export class MockContributionRepository implements ContributionRepository {
  constructor(private readonly store: MockStore) {}

  async listTotals(range?: TimeRange): Promise<ContributionTotals[]> {
    const totals = new Map<UserId, ContributionTotals>();
    const inRange = (at: Date) => !range || (at >= range.from && at < range.to);
    const add = (userId: UserId, counter: Counter, at: Date) => {
      if (!inRange(at)) return;
      const entry = totals.get(userId) ?? {
        userId,
        notes: 0,
        questions: 0,
        answers: 0,
        replies: 0,
        upvotesReceived: 0,
        acceptedAnswers: 0,
        lastContributionAt: at,
      };
      entry[counter] += 1;
      if (at > entry.lastContributionAt) entry.lastContributionAt = at;
      totals.set(userId, entry);
    };

    const { notes, questions, answers, replies, votes } = this.store;
    for (const note of notes.values()) {
      if (note.visibility === "visible") add(note.authorId, "notes", note.createdAt);
    }
    for (const question of questions.values()) {
      if (question.visibility !== "visible") continue;
      add(question.authorId, "questions", question.createdAt);
      const accepted = question.acceptedAnswerId ? answers.get(question.acceptedAnswerId) : null;
      if (accepted?.visibility === "visible") {
        add(accepted.authorId, "acceptedAnswers", accepted.createdAt);
      }
    }
    for (const answer of answers.values()) {
      if (answer.visibility === "visible") add(answer.authorId, "answers", answer.createdAt);
    }
    for (const reply of replies.values()) {
      if (reply.visibility === "visible") add(reply.authorId, "replies", reply.createdAt);
    }

    const targets: Record<VoteTargetType, Map<string, { authorId: UserId; visibility: string }>> = {
      note: notes,
      question: questions,
      answer: answers,
      reply: replies,
    };
    for (const vote of votes.values()) {
      const target = targets[vote.targetType].get(vote.targetId);
      if (target?.visibility === "visible") add(target.authorId, "upvotesReceived", vote.createdAt);
    }
    return [...totals.values()];
  }
}
