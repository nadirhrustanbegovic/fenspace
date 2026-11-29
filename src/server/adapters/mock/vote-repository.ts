import "server-only";
import type { UserId } from "@/domain/identity";
import type { VoteRepository, VoteTargetType } from "@/server/ports";
import { voteKey, type MockStore } from "./store";

export class MockVoteRepository implements VoteRepository {
  constructor(private readonly store: MockStore) {}

  async setVote(input: {
    targetType: VoteTargetType;
    targetId: string;
    voterId: UserId;
    on: boolean;
    at: Date;
  }): Promise<void> {
    // One map entry per (target, voter) mirrors a unique constraint: setting the same
    // state twice, retries and concurrent requests all converge on one vote.
    const key = voteKey(input.targetType, input.targetId, input.voterId);
    if (!input.on) {
      this.store.votes.delete(key);
      return;
    }
    if (!this.store.votes.has(key)) {
      this.store.votes.set(key, {
        targetType: input.targetType,
        targetId: input.targetId,
        voterId: input.voterId,
        createdAt: input.at,
      });
    }
  }

  async countVotes(
    targetType: VoteTargetType,
    targetIds: readonly string[],
  ): Promise<Map<string, number>> {
    const wanted = new Set(targetIds);
    const counts = new Map<string, number>();
    for (const vote of this.store.votes.values()) {
      if (vote.targetType === targetType && wanted.has(vote.targetId)) {
        counts.set(vote.targetId, (counts.get(vote.targetId) ?? 0) + 1);
      }
    }
    return counts;
  }

  async listVotedTargets(
    targetType: VoteTargetType,
    voterId: UserId,
    targetIds: readonly string[],
  ): Promise<Set<string>> {
    return new Set(
      targetIds.filter((targetId) => this.store.votes.has(voteKey(targetType, targetId, voterId))),
    );
  }
}
