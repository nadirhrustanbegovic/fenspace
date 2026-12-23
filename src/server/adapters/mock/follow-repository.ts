import "server-only";
import type { UserId } from "@/domain/identity";
import type { FollowRepository } from "@/server/ports";
import { followKey, type MockStore } from "./store";

export class MockFollowRepository implements FollowRepository {
  constructor(private readonly store: MockStore) {}

  async listFollowedCourseIds(userId: UserId): Promise<string[]> {
    return [...this.store.follows.values()]
      .filter((follow) => follow.userId === userId)
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
      .map((follow) => follow.courseId);
  }

  async setFollow(input: {
    userId: UserId;
    courseId: string;
    on: boolean;
    at: Date;
  }): Promise<void> {
    const key = followKey(input.userId, input.courseId);
    if (!input.on) {
      this.store.follows.delete(key);
    } else if (!this.store.follows.has(key)) {
      this.store.follows.set(key, {
        userId: input.userId,
        courseId: input.courseId,
        createdAt: input.at,
      });
    }
  }
}
