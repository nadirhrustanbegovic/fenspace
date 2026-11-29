import type { UserId } from "@/domain/identity";

/** Everything students can upvote. */
export const VOTE_TARGET_TYPES = ["note", "question", "answer", "reply"] as const;
export type VoteTargetType = (typeof VOTE_TARGET_TYPES)[number];

/**
 * Upvotes. Implementations must guarantee one vote per (target type, target, voter),
 * e.g. with a unique constraint and an upsert/delete, so retries and concurrent requests
 * can never create duplicates. Totals are always computed here, never accepted from clients.
 */
export interface VoteRepository {
  /** Idempotent: sets the voter's vote on or off. */
  setVote(input: {
    targetType: VoteTargetType;
    targetId: string;
    voterId: UserId;
    on: boolean;
    at: Date;
  }): Promise<void>;
  /** Vote totals per target; targets without votes are omitted. */
  countVotes(
    targetType: VoteTargetType,
    targetIds: readonly string[],
  ): Promise<Map<string, number>>;
  /** Which of these targets the voter has upvoted. */
  listVotedTargets(
    targetType: VoteTargetType,
    voterId: UserId,
    targetIds: readonly string[],
  ): Promise<Set<string>>;
}
