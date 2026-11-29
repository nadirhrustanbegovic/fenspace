import "server-only";
import type { UserId } from "@/domain/identity";
import type { DifficultyRating } from "@/domain/ratings";
import type { RatingAggregate, RatingRepository } from "@/server/ports";
import { clone, ratingKey, type MockStore } from "./store";

export class MockRatingRepository implements RatingRepository {
  constructor(private readonly store: MockStore) {}

  async upsert(input: {
    offeringId: string;
    instructorId: string;
    raterId: UserId;
    score: number;
    at: Date;
  }): Promise<void> {
    const key = ratingKey(input.offeringId, input.instructorId, input.raterId);
    const existing = this.store.ratings.get(key);
    this.store.ratings.set(key, {
      offeringId: input.offeringId,
      instructorId: input.instructorId,
      raterId: input.raterId,
      score: input.score,
      createdAt: existing?.createdAt ?? input.at,
      updatedAt: input.at,
    });
  }

  async aggregate(offeringIds: readonly string[]): Promise<RatingAggregate[]> {
    const wanted = new Set(offeringIds);
    const totals = new Map<string, RatingAggregate>();
    for (const rating of this.store.ratings.values()) {
      if (!wanted.has(rating.offeringId)) continue;
      const key = `${rating.offeringId}:${rating.instructorId}`;
      const total = totals.get(key) ?? {
        offeringId: rating.offeringId,
        instructorId: rating.instructorId,
        sum: 0,
        count: 0,
      };
      total.sum += rating.score;
      total.count += 1;
      totals.set(key, total);
    }
    return [...totals.values()];
  }

  async listByRater(raterId: UserId, offeringIds: readonly string[]): Promise<DifficultyRating[]> {
    const wanted = new Set(offeringIds);
    return [...this.store.ratings.values()]
      .filter((rating) => rating.raterId === raterId && wanted.has(rating.offeringId))
      .map(clone);
  }
}
