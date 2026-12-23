import type { UserId } from "@/domain/identity";

/**
 * Courses a student follows: the courses they're taking, shown on Home. One row per
 * (student, course), so repeated clicks can never create duplicates.
 */
export interface FollowRepository {
  /** Oldest follow first. */
  listFollowedCourseIds(userId: UserId): Promise<string[]>;
  /** Idempotent: follows (`on`) or unfollows the course. */
  setFollow(input: { userId: UserId; courseId: string; on: boolean; at: Date }): Promise<void>;
}
