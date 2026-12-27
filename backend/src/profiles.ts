// Student profiles (D-40) at /people/<profile ID>, a random ID. A profile shows the display
// name, program, year, points and the student's recent visible posts: never the email or the
// account number. FAQ entries a moderator wrote are listed without an author everywhere, so
// they don't appear on profiles either.

import { findProgramName, type Account } from "./accounts.ts";
import { listDirectory, type Catalog, type DirectoryEntry } from "./catalog.ts";
import {
  loadVisibleContent,
  newestFirst,
  noteTarget,
  questionTarget,
  type ContentTarget,
} from "./content.ts";
import { standingOf, type Standing } from "./contributors.ts";
import type { Db } from "./database.ts";
import { followedCourseIds } from "./follows.ts";
import { hiddenPostsOf, type HiddenPost } from "./moderation.ts";
import { ROLE_LABELS } from "./permissions.ts";
import { excerpt } from "./text.ts";

/** How many of each kind of post a profile lists, newest first. */
export const PROFILE_LIST_LIMIT = 10;
const ANSWER_EXCERPT_LENGTH = 140;

export type ProfileItem = {
  id: number;
  /** The note or question title; for answers, the question they answer. */
  title: string;
  /** Answers only: the start of the answer. */
  excerpt: string | null;
  courseCode: string;
  createdAt: string;
  target: ContentTarget;
};

export type ProfileView = {
  profileId: string;
  displayName: string;
  programName: string | null;
  yearOfStudy: number | null;
  isViewer: boolean;
  standing: Standing;
  notes: ProfileItem[];
  questions: ProfileItem[];
  answers: ProfileItem[];
};

/** The signed-in student's own profile, with the private details only they see. */
export type OwnProfile = ProfileView & {
  email: string;
  roleLabel: string;
  programId: number;
  followedCourses: DirectoryEntry[];
  /** Posts a moderator hid, with the reason. Only the author sees them (D-41). */
  hiddenPosts: HiddenPost[];
};

export function profileView(
  db: Db,
  catalog: Catalog,
  viewer: Account,
  account: Account,
  today: string,
): ProfileView {
  const content = loadVisibleContent(db, catalog);
  const codeOf = (courseId: number) => catalog.courseById[courseId].code;

  const notes = content.notes
    .filter((note) => note.studentId === account.id)
    .sort(newestFirst)
    .slice(0, PROFILE_LIST_LIMIT)
    .map((note) => ({
      id: note.id,
      title: note.title,
      excerpt: null,
      courseCode: codeOf(note.courseId),
      createdAt: note.createdAt,
      target: noteTarget(note),
    }));
  const questions = content.questions
    .filter(
      (question) =>
        question.studentId === account.id && (question.kind === "discussion" || question.promoted),
    )
    .sort(newestFirst)
    .slice(0, PROFILE_LIST_LIMIT)
    .map((question) => ({
      id: question.id,
      title: question.title,
      excerpt: null,
      courseCode: codeOf(question.courseId),
      createdAt: question.createdAt,
      target: questionTarget(question.id),
    }));
  const answers = content.answers
    .filter((answer) => answer.studentId === account.id)
    .sort(newestFirst)
    .slice(0, PROFILE_LIST_LIMIT)
    .map((answer) => {
      const question = content.questionById[answer.questionId];
      return {
        id: answer.id,
        title: question.title,
        excerpt: excerpt(answer.body, ANSWER_EXCERPT_LENGTH),
        courseCode: codeOf(question.courseId),
        createdAt: answer.createdAt,
        target: questionTarget(question.id, answer.id),
      };
    });

  return {
    profileId: account.publicId,
    displayName: account.displayName,
    programName: findProgramName(db, account.programId),
    yearOfStudy: account.yearOfStudy,
    isViewer: account.id === viewer.id,
    standing: standingOf(db, catalog, account.id, today),
    notes: notes,
    questions: questions,
    answers: answers,
  };
}

export function ownProfile(db: Db, catalog: Catalog, viewer: Account, today: string): OwnProfile {
  const profile = profileView(db, catalog, viewer, viewer, today);
  const followed = followedCourseIds(db, catalog, viewer.id);
  return {
    profileId: profile.profileId,
    displayName: profile.displayName,
    programName: profile.programName,
    yearOfStudy: profile.yearOfStudy,
    isViewer: true,
    standing: profile.standing,
    notes: profile.notes,
    questions: profile.questions,
    answers: profile.answers,
    email: viewer.email,
    roleLabel: ROLE_LABELS[viewer.role],
    programId: viewer.programId,
    followedCourses: listDirectory(db, catalog, followed).filter((course) => course.following),
    hiddenPosts: hiddenPostsOf(db, catalog, viewer.id),
  };
}
