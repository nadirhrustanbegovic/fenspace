import type { UserId } from "@/domain/identity";
import type { DifficultyRating } from "@/domain/ratings";

export interface RatingAggregate {
  offeringId: string;
  instructorId: string;
  sum: number;
  count: number;
}

/**
 * Difficulty ratings. Implementations must keep exactly one rating per
 * (rater, offering, instructor), e.g. with a unique constraint and an upsert.
 */
export interface RatingRepository {
  /** Inserts or replaces the rater's score. */
  upsert(input: {
    offeringId: string;
    instructorId: string;
    raterId: UserId;
    score: number;
    at: Date;
  }): Promise<void>;
  /** Sums and counts per (offering, instructor). Never exposes who rated what. */
  aggregate(offeringIds: readonly string[]): Promise<RatingAggregate[]>;
  /** The rater's own ratings, shown only to that rater. */
  listByRater(raterId: UserId, offeringIds: readonly string[]): Promise<DifficultyRating[]>;
}
