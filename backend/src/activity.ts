// Home (D-40): the courses a student follows, the new posts in them, and what happened to the
// student's own posts. Activity is worked out from the posts themselves, never stored
// separately, so it can't drift out of step. Nothing a student did themselves is listed.

import type { Account } from "./accounts.ts";
import { listDirectory, type Catalog, type DirectoryEntry } from "./catalog.ts";
import {
  loadVisibleContent,
  newestFirst,
  noteTarget,
  questionTarget,
  type ContentTarget,
} from "./content.ts";
import type { Db } from "./database.ts";
import { followedCourseIds } from "./follows.ts";
import { peopleLookup } from "./people.ts";

export const RECENT_ACTIVITY_LIMIT = 12;
export const PERSONAL_ACTIVITY_LIMIT = 8;

/**
 * note, question, answer: new in a followed course. answer_to_question, reply_to_answer,
 * answer_accepted: something another student did to the viewer's own posts.
 */
export type ActivityKind =
  "note" | "question" | "answer" | "answer_to_question" | "reply_to_answer" | "answer_accepted";

/** One line, such as "Lena Sample shared “Week 3 summary” · CSX101". */
export type ActivityItem = {
  key: string;
  kind: ActivityKind;
  actorName: string;
  actorProfileId: string | null;
  /** The note or question title. */
  subject: string;
  courseCode: string;
  at: string;
  /** Newer than the viewer's last visit to Home. */
  isNew: boolean;
  target: ContentTarget;
};

export type HomeView = {
  /** The followed courses, by code. */
  courses: DirectoryEntry[];
  recent: ActivityItem[];
  forYou: ActivityItem[];
  /** When this was worked out; Home then marks activity up to here as seen. */
  computedAt: string;
};

type Draft = {
  kind: ActivityKind;
  id: number;
  actorId: number;
  subject: string;
  courseId: number;
  createdAt: string;
  target: ContentTarget;
};

export function homeView(db: Db, catalog: Catalog, viewer: Account, now: Date): HomeView {
  const followed = followedCourseIds(db, catalog, viewer.id);
  const content = loadVisibleContent(db, catalog);

  const recent: Draft[] = [];
  content.notes.forEach((note) => {
    if (note.studentId !== viewer.id && followed.indexOf(note.courseId) !== -1) {
      recent.push({
        kind: "note",
        id: note.id,
        actorId: note.studentId,
        subject: note.title,
        courseId: note.courseId,
        createdAt: note.createdAt,
        target: noteTarget(note),
      });
    }
  });
  content.questions.forEach((question) => {
    if (
      question.kind === "discussion" &&
      question.studentId !== viewer.id &&
      followed.indexOf(question.courseId) !== -1
    ) {
      recent.push({
        kind: "question",
        id: question.id,
        actorId: question.studentId,
        subject: question.title,
        courseId: question.courseId,
        createdAt: question.createdAt,
        target: questionTarget(question.id),
      });
    }
  });

  const forYou: Draft[] = [];
  content.answers.forEach((answer) => {
    const question = content.questionById[answer.questionId];
    if (answer.studentId === viewer.id) {
      // The asker accepted the viewer's answer.
      if (
        question.acceptedAnswerId === answer.id &&
        question.acceptedAt !== null &&
        question.studentId !== viewer.id
      ) {
        forYou.push({
          kind: "answer_accepted",
          id: answer.id,
          actorId: question.studentId,
          subject: question.title,
          courseId: question.courseId,
          createdAt: question.acceptedAt,
          target: questionTarget(question.id, answer.id),
        });
      }
      return;
    }
    if (question.studentId === viewer.id) {
      forYou.push({
        kind: "answer_to_question",
        id: answer.id,
        actorId: answer.studentId,
        subject: question.title,
        courseId: question.courseId,
        createdAt: answer.createdAt,
        target: questionTarget(question.id, answer.id),
      });
    } else if (followed.indexOf(question.courseId) !== -1) {
      recent.push({
        kind: "answer",
        id: answer.id,
        actorId: answer.studentId,
        subject: question.title,
        courseId: question.courseId,
        createdAt: answer.createdAt,
        target: questionTarget(question.id, answer.id),
      });
    }
  });
  content.replies.forEach((reply) => {
    const answer = content.answerById[reply.answerId];
    if (answer.studentId === viewer.id && reply.studentId !== viewer.id) {
      const question = content.questionById[answer.questionId];
      forYou.push({
        kind: "reply_to_answer",
        id: reply.id,
        actorId: reply.studentId,
        subject: question.title,
        courseId: question.courseId,
        createdAt: reply.createdAt,
        target: questionTarget(question.id, answer.id),
      });
    }
  });

  const seenAt = activitySeenAt(db, viewer.id);
  const personOf = peopleLookup(db);
  function toItem(draft: Draft): ActivityItem {
    const actor = personOf(draft.actorId);
    return {
      key: `${draft.kind}:${draft.id}`,
      kind: draft.kind,
      actorName: actor.name,
      actorProfileId: actor.profileId,
      subject: draft.subject,
      courseCode: catalog.courseById[draft.courseId].code,
      at: draft.createdAt,
      isNew: seenAt === null || draft.createdAt > seenAt,
      target: draft.target,
    };
  }

  return {
    courses: listDirectory(db, catalog, followed).filter((course) => course.following),
    recent: recent.sort(newestFirst).slice(0, RECENT_ACTIVITY_LIMIT).map(toItem),
    forYou: forYou.sort(newestFirst).slice(0, PERSONAL_ACTIVITY_LIMIT).map(toItem),
    computedAt: now.toISOString(),
  };
}

function activitySeenAt(db: Db, studentId: number): string | null {
  const row = db
    .prepare("SELECT activity_seen_at FROM students WHERE student_id = ?")
    .get(studentId) as { activity_seen_at: string | null } | undefined;
  return row ? row.activity_seen_at : null;
}

/**
 * Marks activity up to `upTo` (when Home was worked out) as seen. Never moves backwards and
 * never past the current time, whatever the browser sends.
 */
export function markActivitySeen(db: Db, studentId: number, upTo: Date, now: Date): void {
  const at = (upTo.getTime() > now.getTime() ? now : upTo).toISOString();
  const previous = activitySeenAt(db, studentId);
  if (previous === null || previous < at) {
    db.prepare("UPDATE students SET activity_seen_at = ? WHERE student_id = ?").run(at, studentId);
  }
}
