import type { UserId } from "@/domain/identity";

/** Something new in a course: a shared note, a discussion question or an answer. */
export type CourseActivity =
  | {
      kind: "note";
      id: string;
      courseId: string;
      offeringId: string;
      weekId: string;
      authorId: UserId;
      title: string;
      at: Date;
    }
  | { kind: "question"; id: string; courseId: string; authorId: UserId; title: string; at: Date }
  | {
      kind: "answer";
      id: string;
      questionId: string;
      questionTitle: string;
      courseId: string;
      authorId: UserId;
      at: Date;
    };

/** Something that happened to the student's own content. `actorId` is the other student. */
export type PersonalActivity =
  | {
      kind: "answer_to_question";
      id: string;
      questionId: string;
      questionTitle: string;
      courseId: string;
      actorId: UserId;
      at: Date;
    }
  | {
      kind: "reply_to_answer";
      id: string;
      questionId: string;
      questionTitle: string;
      courseId: string;
      actorId: UserId;
      at: Date;
    }
  | {
      kind: "answer_accepted";
      id: string;
      questionId: string;
      questionTitle: string;
      courseId: string;
      actorId: UserId;
      at: Date;
    };

/**
 * Activity is read from the content itself (no separate event table that could drift out of
 * sync). Only visible content counts; nothing a student did themselves is listed.
 */
export interface ActivityRepository {
  /** Newest first, at most `limit`, excluding content by `excludeAuthorId`. */
  listCourseActivity(
    courseIds: readonly string[],
    options: { limit: number; excludeAuthorId: UserId },
  ): Promise<CourseActivity[]>;
  /** Newest first, at most `limit`. */
  listPersonalActivity(userId: UserId, options: { limit: number }): Promise<PersonalActivity[]>;
  /** When the student last opened Home; null if never. */
  getSeenAt(userId: UserId): Promise<Date | null>;
  setSeenAt(userId: UserId, at: Date): Promise<void>;
}
