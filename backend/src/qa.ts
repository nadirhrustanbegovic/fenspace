// Course Q&A (brief §6B and §6C): FAQ entries, discussion questions, answers and replies.
//
// - FAQ entries and discussion questions are rows of one table with a kind (D-21), so a
//   moderator can move a good discussion question into the FAQ without copying it: its asker,
//   answers and votes stay with it.
// - Replies attach to answers only, one level deep (D-23).
// - Only the asker accepts an answer, and the accepted answer is separate from the most
//   upvoted one (D-24). FAQ entries have no accepted answer; their best answer is the top voted.
// - A locked question takes no new answers or replies; reading, editing and voting still work.
//
// visibility: visible, hidden (by a moderator) or removed (by its author). Every table is read
// on its own and combined in code (D-44).

import type { Account } from "./accounts.ts";
import { getCourseContext, offeringsOf, type Catalog } from "./catalog.ts";
import type { Db } from "./database.ts";
import { peopleLookup, type Person } from "./people.ts";
import { can } from "./permissions.ts";
import { compareByNewest, compareByVotes } from "./ranking.ts";
import { contentKey, openReportKeysOf } from "./reported.ts";
import { excerpt } from "./text.ts";
import { checkText, cleanText, optionalId, type FieldErrors } from "./validation.ts";
import { votersOf } from "./votes.ts";

export type QuestionKind = "faq" | "discussion";

export type QuestionRow = {
  question_id: number;
  course_id: number | null;
  offering_id: number | null;
  kind: string;
  student_id: number;
  question: string | null;
  details: string | null;
  created_at: string | null;
  accepted_answer_id: number | null;
  accepted_at: string | null;
  promoted_at: string | null;
  promoted_by: number | null;
  visibility: string;
  updated_at: string | null;
  locked_at: string | null;
  locked_by: number | null;
};

export type AnswerRow = {
  answer_id: number;
  question_id: number;
  student_id: number;
  offering_id: number | null;
  answer_text: string | null;
  created_at: string | null;
  visibility: string;
  updated_at: string | null;
};

export type ReplyRow = {
  reply_id: number;
  answer_id: number;
  student_id: number;
  reply_text: string;
  visibility: string;
  created_at: string;
  updated_at: string | null;
};

// ---------- Reading ----------

const QUESTION_COLUMNS =
  "question_id, course_id, offering_id, kind, student_id, question, details, created_at, " +
  "accepted_answer_id, accepted_at, promoted_at, promoted_by, visibility, updated_at, " +
  "locked_at, locked_by";
const ANSWER_COLUMNS =
  "answer_id, question_id, student_id, offering_id, answer_text, created_at, visibility, updated_at";
const REPLY_COLUMNS =
  "reply_id, answer_id, student_id, reply_text, visibility, created_at, updated_at";

export function findQuestion(db: Db, questionId: number): QuestionRow | null {
  const row = db
    .prepare(`SELECT ${QUESTION_COLUMNS} FROM questions WHERE question_id = ?`)
    .get(questionId) as QuestionRow | undefined;
  return row ?? null;
}

export function findAnswer(db: Db, answerId: number): AnswerRow | null {
  const row = db
    .prepare(`SELECT ${ANSWER_COLUMNS} FROM answers WHERE answer_id = ?`)
    .get(answerId) as AnswerRow | undefined;
  return row ?? null;
}

export function findReply(db: Db, replyId: number): ReplyRow | null {
  const row = db.prepare(`SELECT ${REPLY_COLUMNS} FROM replies WHERE reply_id = ?`).get(replyId) as
    ReplyRow | undefined;
  return row ?? null;
}

function visibleQuestionsOf(db: Db, courseId: number, kind: QuestionKind): QuestionRow[] {
  return db
    .prepare(
      `SELECT ${QUESTION_COLUMNS} FROM questions
      WHERE course_id = ? AND kind = ? AND visibility = 'visible'`,
    )
    .all(courseId, kind) as QuestionRow[];
}

function answersOf(db: Db, questionId: number): AnswerRow[] {
  return db
    .prepare(`SELECT ${ANSWER_COLUMNS} FROM answers WHERE question_id = ?`)
    .all(questionId) as AnswerRow[];
}

/** Visible replies to an answer, oldest first, so a conversation reads top to bottom. */
function visibleRepliesOf(db: Db, answerId: number): ReplyRow[] {
  const rows = db
    .prepare(`SELECT ${REPLY_COLUMNS} FROM replies WHERE answer_id = ? AND visibility = 'visible'`)
    .all(answerId) as ReplyRow[];
  return rows.sort((a, b) => a.created_at.localeCompare(b.created_at) || a.reply_id - b.reply_id);
}

/** The question, if it can be shown: visible, and of a course that exists. */
export function visibleQuestion(db: Db, catalog: Catalog, questionId: number): QuestionRow | null {
  const question = findQuestion(db, questionId);
  if (question === null || question.visibility !== "visible" || question.course_id === null) {
    return null;
  }
  return catalog.courseById[question.course_id] ? question : null;
}

/** The answer and its question, if both are visible. */
export function visibleAnswer(
  db: Db,
  catalog: Catalog,
  answerId: number,
): { answer: AnswerRow; question: QuestionRow } | null {
  const answer = findAnswer(db, answerId);
  if (answer === null || answer.visibility !== "visible") {
    return null;
  }
  const question = visibleQuestion(db, catalog, answer.question_id);
  return question === null ? null : { answer: answer, question: question };
}

/** The reply, its answer and its question, if all three are visible. */
export function visibleReply(
  db: Db,
  catalog: Catalog,
  replyId: number,
): { reply: ReplyRow; answer: AnswerRow; question: QuestionRow } | null {
  const reply = findReply(db, replyId);
  if (reply === null || reply.visibility !== "visible") {
    return null;
  }
  const parent = visibleAnswer(db, catalog, reply.answer_id);
  return parent === null
    ? null
    : { reply: reply, answer: parent.answer, question: parent.question };
}

// ---------- What the pages show ----------

/**
 * Never the author's email or account number: only the display name and the public profile ID
 * (null when there is no profile to open).
 */
export type ReplyView = {
  id: number;
  body: string;
  authorName: string;
  authorProfileId: string | null;
  createdAt: string;
  edited: boolean;
  voteCount: number;
  viewerHasVoted: boolean;
  canVote: boolean;
  isOwn: boolean;
} & SafetyFlags;

/**
 * Report (students) or Hide (moderators) for one post (D-51). The server checks both again.
 * reported: the viewer has an open report on it, so the page shows "Reported" instead.
 */
export type SafetyFlags = { canReport: boolean; reported: boolean; canHide: boolean };

export type AnswerView = {
  id: number;
  /** Null when the author removed the answer but replies to it remain. */
  body: string | null;
  removed: boolean;
  authorName: string | null;
  authorProfileId: string | null;
  createdAt: string;
  edited: boolean;
  /** The semester the advice is based on, if the author chose one. */
  periodLabel: string | null;
  voteCount: number;
  viewerHasVoted: boolean;
  canVote: boolean;
  isOwn: boolean;
  /** Chosen by the asker (discussion questions only). */
  isAccepted: boolean;
  /** The most upvoted of several answers. Independent of isAccepted. */
  isTopVoted: boolean;
  canReply: boolean;
  replyCount: number;
  /** Empty in the FAQ list; the question page shows them. */
  replies: ReplyView[];
} & SafetyFlags;

export type QuestionView = {
  id: number;
  kind: QuestionKind;
  title: string;
  details: string | null;
  /** Null for FAQ entries the moderators wrote; set for promoted discussion questions. */
  authorName: string | null;
  authorProfileId: string | null;
  createdAt: string;
  edited: boolean;
  periodLabel: string | null;
  voteCount: number;
  viewerHasVoted: boolean;
  canVote: boolean;
  isOwn: boolean;
  canEdit: boolean;
  canRemove: boolean;
  canAccept: boolean;
  canPromote: boolean;
  canLock: boolean;
  canAnswer: boolean;
  locked: boolean;
  resolved: boolean;
  promoted: boolean;
  answerCount: number;
} & SafetyFlags;

export type ThreadView = {
  course: { id: number; code: string; title: string };
  /** The semester the course pages open on, for the links back to Course Q&A. */
  defaultOfferingId: number | null;
  question: QuestionView;
  /** Accepted answer first, then by votes; removed answers with replies last. */
  answers: AnswerView[];
  /** Semesters an FAQ answer can be based on, newest first. */
  semesterOptions: { id: number; label: string }[];
};

export type FaqEntry = {
  id: number;
  title: string;
  details: string | null;
  /** Set when the entry started as a student's discussion question. */
  askedBy: string | null;
  askedByProfileId: string | null;
  locked: boolean;
  canAnswer: boolean;
  /** Ranked by votes. */
  answers: AnswerView[];
};

export type DiscussionSort = "latest" | "popular" | "unanswered";

export type DiscussionSummary = {
  id: number;
  title: string;
  excerpt: string | null;
  authorName: string;
  authorProfileId: string | null;
  createdAt: string;
  periodLabel: string | null;
  voteCount: number;
  answerCount: number;
  resolved: boolean;
  locked: boolean;
};

export type DiscussionPage = {
  sort: DiscussionSort;
  items: DiscussionSummary[];
  page: number;
  pageCount: number;
  total: number;
};

export const DISCUSSION_SORTS: DiscussionSort[] = ["latest", "popular", "unanswered"];
export const DISCUSSION_PAGE_SIZE = 10;
const EXCERPT_LENGTH = 180;

export function toDiscussionSort(value: unknown): DiscussionSort {
  const found = DISCUSSION_SORTS.find((sort) => sort === value);
  return found ?? "latest";
}

/** Looks up display names once per author. Deleted accounts show as "Former student". */
/** The labels of the course's semesters, by offering ID. */
function periodLabels(catalog: Catalog, courseId: number): Record<number, string> {
  const labels: Record<number, string> = {};
  offeringsOf(catalog, courseId).forEach((offering) => {
    labels[offering.id] = catalog.periodById[offering.periodId].label;
  });
  return labels;
}

function labelOf(labels: Record<number, string>, offeringId: number | null): string | null {
  return offeringId === null ? null : (labels[offeringId] ?? null);
}

function isEdited(createdAt: string | null, updatedAt: string | null): boolean {
  return createdAt !== null && updatedAt !== null && updatedAt > createdAt;
}

/** The first characters of a question's details, on one line. */
type ViewHelpers = {
  db: Db;
  viewer: Account;
  personOf: (studentId: number) => Person;
  labels: Record<number, string>;
  /** The viewer's open reports, keyed "type:id". */
  reported: Record<string, boolean>;
};

/** Moderators hide posts instead of reporting them; nobody reports their own post. */
function safetyFlags(
  helpers: ViewHelpers,
  type: string,
  id: number,
  authorId: number | null,
): SafetyFlags {
  const role = helpers.viewer.role;
  const moderator = can(role, "moderation:act");
  return {
    canReport:
      !moderator &&
      authorId !== null &&
      authorId !== helpers.viewer.id &&
      can(role, "content:report"),
    reported: helpers.reported[contentKey(type, id)] === true,
    canHide: moderator,
  };
}

function replyView(helpers: ViewHelpers, reply: ReplyRow, answerRemoved: boolean): ReplyView {
  const viewer = helpers.viewer;
  const voters = votersOf(helpers.db, "reply", reply.reply_id);
  // Replies under a removed answer stay readable but can't be changed or voted on.
  const isOwn = !answerRemoved && reply.student_id === viewer.id;
  const flags = safetyFlags(helpers, "reply", reply.reply_id, reply.student_id);
  return {
    id: reply.reply_id,
    body: reply.reply_text,
    authorName: helpers.personOf(reply.student_id).name,
    authorProfileId: helpers.personOf(reply.student_id).profileId,
    createdAt: reply.created_at,
    edited: isEdited(reply.created_at, reply.updated_at),
    voteCount: voters.length,
    viewerHasVoted: voters.indexOf(viewer.id) !== -1,
    canVote: !answerRemoved && can(viewer.role, "content:vote") && reply.student_id !== viewer.id,
    isOwn: isOwn,
    canReport: flags.canReport,
    reported: flags.reported,
    canHide: flags.canHide,
  };
}

function answerView(
  helpers: ViewHelpers,
  answer: AnswerRow,
  question: QuestionRow,
  replies: ReplyRow[],
  withReplies: boolean,
): AnswerView {
  const viewer = helpers.viewer;
  const removed = answer.visibility !== "visible";
  const voters = removed ? [] : votersOf(helpers.db, "answer", answer.answer_id);
  const isOwn = !removed && answer.student_id === viewer.id;
  const locked = question.locked_at !== null;
  const flags = safetyFlags(
    helpers,
    "answer",
    answer.answer_id,
    removed ? null : answer.student_id,
  );
  return {
    id: answer.answer_id,
    body: removed ? null : (answer.answer_text ?? ""),
    removed: removed,
    authorName: removed ? null : helpers.personOf(answer.student_id).name,
    authorProfileId: removed ? null : helpers.personOf(answer.student_id).profileId,
    createdAt: answer.created_at ?? "",
    edited: !removed && isEdited(answer.created_at, answer.updated_at),
    periodLabel: removed ? null : labelOf(helpers.labels, answer.offering_id),
    voteCount: voters.length,
    viewerHasVoted: voters.indexOf(viewer.id) !== -1,
    canVote: !removed && can(viewer.role, "content:vote") && answer.student_id !== viewer.id,
    isOwn: isOwn,
    isAccepted:
      !removed &&
      question.kind === "discussion" &&
      question.accepted_answer_id === answer.answer_id,
    isTopVoted: false,
    canReply: !removed && !locked && can(viewer.role, "content:create"),
    replyCount: replies.length,
    replies: withReplies ? replies.map((reply) => replyView(helpers, reply, removed)) : [],
    canReport: flags.canReport,
    reported: flags.reported,
    canHide: !removed && flags.canHide,
  };
}

/** Marks the first of several ranked answers as top voted, if it has any votes. */
function markTopVoted(ranked: AnswerView[]): void {
  if (ranked.length > 1 && ranked[0].voteCount > 0) {
    ranked[0].isTopVoted = true;
  }
}

/** A question with all its answers and replies, for the question page. */
export function threadView(
  db: Db,
  catalog: Catalog,
  viewer: Account,
  question: QuestionRow,
  today: string,
): ThreadView {
  const courseId = question.course_id ?? 0;
  const course = catalog.courseById[courseId];
  const helpers: ViewHelpers = {
    db: db,
    viewer: viewer,
    personOf: peopleLookup(db),
    labels: periodLabels(catalog, courseId),
    reported: openReportKeysOf(db, viewer.id),
  };

  // An answer its author removed stays as a placeholder while replies to it remain. An answer
  // a moderator hid disappears together with its replies (D-51).
  const views: AnswerView[] = [];
  answersOf(db, question.question_id).forEach((answer) => {
    const replies = visibleRepliesOf(db, answer.answer_id);
    if (
      answer.visibility === "visible" ||
      (answer.visibility === "removed" && replies.length > 0)
    ) {
      views.push(answerView(helpers, answer, question, replies, true));
    }
  });
  const visible = views.filter((view) => !view.removed).sort(compareByVotes);
  markTopVoted(visible);
  const placeholders = views
    .filter((view) => view.removed)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id - b.id);
  const ordered = visible
    .filter((view) => view.isAccepted)
    .concat(visible.filter((view) => !view.isAccepted))
    .concat(placeholders);

  const isDiscussion = question.kind === "discussion";
  const isOwn = question.student_id === viewer.id;
  const locked = question.locked_at !== null;
  const voters = isDiscussion ? votersOf(db, "question", question.question_id) : [];
  const showAuthor = isDiscussion || question.promoted_at !== null;
  const asker = showAuthor ? helpers.personOf(question.student_id) : null;
  const context = getCourseContext(catalog, courseId, null, today);
  // FAQ entries a moderator wrote have no student author to report.
  const flags = safetyFlags(
    helpers,
    "question",
    question.question_id,
    showAuthor ? question.student_id : null,
  );

  return {
    course: { id: course.id, code: course.code, title: course.title },
    defaultOfferingId: context !== null && context.selected !== null ? context.selected.id : null,
    question: {
      id: question.question_id,
      kind: isDiscussion ? "discussion" : "faq",
      title: question.question ?? "",
      details: question.details,
      authorName: asker === null ? null : asker.name,
      authorProfileId: asker === null ? null : asker.profileId,
      createdAt: question.created_at ?? "",
      edited: isEdited(question.created_at, question.updated_at),
      periodLabel: labelOf(helpers.labels, question.offering_id),
      voteCount: voters.length,
      viewerHasVoted: voters.indexOf(viewer.id) !== -1,
      canVote: isDiscussion && !isOwn && can(viewer.role, "content:vote"),
      isOwn: isDiscussion && isOwn,
      canEdit: isDiscussion ? isOwn : can(viewer.role, "faq:manage"),
      canRemove: isDiscussion && isOwn,
      canAccept: isDiscussion && isOwn,
      canPromote: isDiscussion && can(viewer.role, "faq:manage"),
      canLock: can(viewer.role, "moderation:act"),
      canAnswer: !locked && can(viewer.role, "content:create"),
      locked: locked,
      resolved: visible.some((view) => view.isAccepted),
      promoted: question.promoted_at !== null,
      answerCount: visible.length,
      canReport: flags.canReport,
      reported: flags.reported,
      canHide: flags.canHide,
    },
    answers: ordered,
    semesterOptions: offeringsOf(catalog, courseId).map((offering) => ({
      id: offering.id,
      label: catalog.periodById[offering.periodId].label,
    })),
  };
}

/** The course's FAQ, in the order the entries were added, each with its answers by votes. */
export function faqEntries(
  db: Db,
  catalog: Catalog,
  viewer: Account,
  courseId: number,
): FaqEntry[] {
  const helpers: ViewHelpers = {
    db: db,
    viewer: viewer,
    personOf: peopleLookup(db),
    labels: periodLabels(catalog, courseId),
    reported: openReportKeysOf(db, viewer.id),
  };
  const canCreate = can(viewer.role, "content:create");
  const questions = visibleQuestionsOf(db, courseId, "faq").sort((a, b) => {
    const aAdded = a.promoted_at ?? a.created_at ?? "";
    const bAdded = b.promoted_at ?? b.created_at ?? "";
    return aAdded.localeCompare(bAdded) || a.question_id - b.question_id;
  });

  return questions.map((question) => {
    const answers = answersOf(db, question.question_id)
      .filter((answer) => answer.visibility === "visible")
      .map((answer) =>
        answerView(helpers, answer, question, visibleRepliesOf(db, answer.answer_id), false),
      )
      .sort(compareByVotes);
    markTopVoted(answers);
    const locked = question.locked_at !== null;
    const asker = question.promoted_at !== null ? helpers.personOf(question.student_id) : null;
    return {
      id: question.question_id,
      title: question.question ?? "",
      details: question.details,
      askedBy: asker === null ? null : asker.name,
      askedByProfileId: asker === null ? null : asker.profileId,
      locked: locked,
      canAnswer: canCreate && !locked,
      answers: answers,
    };
  });
}

/** One page of the course's discussion questions. */
export function discussionPage(
  db: Db,
  catalog: Catalog,
  courseId: number,
  sort: DiscussionSort,
  requestedPage: number,
): DiscussionPage {
  const personOf = peopleLookup(db);
  const labels = periodLabels(catalog, courseId);
  let items: DiscussionSummary[] = visibleQuestionsOf(db, courseId, "discussion").map(
    (question) => {
      const answerIds = answersOf(db, question.question_id)
        .filter((answer) => answer.visibility === "visible")
        .map((answer) => answer.answer_id);
      return {
        id: question.question_id,
        title: question.question ?? "",
        excerpt: excerpt(question.details, EXCERPT_LENGTH),
        authorName: personOf(question.student_id).name,
        authorProfileId: personOf(question.student_id).profileId,
        createdAt: question.created_at ?? "",
        periodLabel: labelOf(labels, question.offering_id),
        voteCount: votersOf(db, "question", question.question_id).length,
        answerCount: answerIds.length,
        resolved:
          question.accepted_answer_id !== null &&
          answerIds.indexOf(question.accepted_answer_id) !== -1,
        locked: question.locked_at !== null,
      };
    },
  );
  if (sort === "unanswered") {
    items = items.filter((item) => item.answerCount === 0);
  }
  items.sort(sort === "popular" ? compareByVotes : compareByNewest);

  const pageCount = Math.max(1, Math.ceil(items.length / DISCUSSION_PAGE_SIZE));
  const page = Math.min(Math.max(1, requestedPage), pageCount);
  return {
    sort: sort,
    items: items.slice((page - 1) * DISCUSSION_PAGE_SIZE, page * DISCUSSION_PAGE_SIZE),
    page: page,
    pageCount: pageCount,
    total: items.length,
  };
}

// ---------- Writing ----------

export function createQuestion(
  db: Db,
  input: {
    courseId: number;
    offeringId: number | null;
    kind: QuestionKind;
    studentId: number;
    title: string;
    details: string | null;
  },
  now: Date,
): number {
  const at = now.toISOString();
  const result = db
    .prepare(
      `INSERT INTO questions (course_id, offering_id, kind, student_id, question, details,
        created_at, visibility, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'visible', ?)`,
    )
    .run(
      input.courseId,
      input.offeringId,
      input.kind,
      input.studentId,
      input.title,
      input.details,
      at,
      at,
    );
  return Number(result.lastInsertRowid);
}

export function updateQuestionText(
  db: Db,
  questionId: number,
  text: QuestionText,
  now: Date,
): void {
  db.prepare(
    "UPDATE questions SET question = ?, details = ?, updated_at = ? WHERE question_id = ?",
  ).run(text.title, text.details, now.toISOString(), questionId);
}

export function markQuestionRemoved(db: Db, questionId: number, now: Date): void {
  db.prepare(
    "UPDATE questions SET visibility = 'removed', updated_at = ? WHERE question_id = ?",
  ).run(now.toISOString(), questionId);
}

/** Moves a discussion question into the FAQ, keeping its asker, answers and votes. */
export function promoteQuestion(db: Db, questionId: number, moderatorId: number, now: Date): void {
  db.prepare(
    "UPDATE questions SET kind = 'faq', promoted_at = ?, promoted_by = ? WHERE question_id = ?",
  ).run(now.toISOString(), moderatorId, questionId);
}

export function setQuestionLocked(
  db: Db,
  questionId: number,
  locked: boolean,
  moderatorId: number,
  now: Date,
): void {
  db.prepare("UPDATE questions SET locked_at = ?, locked_by = ? WHERE question_id = ?").run(
    locked ? now.toISOString() : null,
    locked ? moderatorId : null,
    questionId,
  );
}

export function setAcceptedAnswer(
  db: Db,
  questionId: number,
  answerId: number | null,
  now: Date,
): void {
  db.prepare(
    "UPDATE questions SET accepted_answer_id = ?, accepted_at = ? WHERE question_id = ?",
  ).run(answerId, answerId === null ? null : now.toISOString(), questionId);
}

export function createAnswer(
  db: Db,
  input: { questionId: number; studentId: number; offeringId: number | null; body: string },
  now: Date,
): number {
  const at = now.toISOString();
  const result = db
    .prepare(
      `INSERT INTO answers (question_id, student_id, offering_id, answer_text, created_at,
        visibility, updated_at)
      VALUES (?, ?, ?, ?, ?, 'visible', ?)`,
    )
    .run(input.questionId, input.studentId, input.offeringId, input.body, at, at);
  return Number(result.lastInsertRowid);
}

export function updateAnswerText(db: Db, answerId: number, body: string, now: Date): void {
  db.prepare("UPDATE answers SET answer_text = ?, updated_at = ? WHERE answer_id = ?").run(
    body,
    now.toISOString(),
    answerId,
  );
}

/** Removes the answer; if it was the accepted one, the question has no accepted answer again. */
export function markAnswerRemoved(
  db: Db,
  answer: AnswerRow,
  question: QuestionRow,
  now: Date,
): void {
  db.exec("BEGIN");
  try {
    db.prepare("UPDATE answers SET visibility = 'removed', updated_at = ? WHERE answer_id = ?").run(
      now.toISOString(),
      answer.answer_id,
    );
    if (question.accepted_answer_id === answer.answer_id) {
      setAcceptedAnswer(db, question.question_id, null, now);
    }
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

export function createReply(
  db: Db,
  input: { answerId: number; studentId: number; body: string },
  now: Date,
): number {
  const at = now.toISOString();
  const result = db
    .prepare(
      `INSERT INTO replies (answer_id, student_id, reply_text, visibility, created_at, updated_at)
      VALUES (?, ?, ?, 'visible', ?, ?)`,
    )
    .run(input.answerId, input.studentId, input.body, at, at);
  return Number(result.lastInsertRowid);
}

export function updateReplyText(db: Db, replyId: number, body: string, now: Date): void {
  db.prepare("UPDATE replies SET reply_text = ?, updated_at = ? WHERE reply_id = ?").run(
    body,
    now.toISOString(),
    replyId,
  );
}

export function markReplyRemoved(db: Db, replyId: number, now: Date): void {
  db.prepare("UPDATE replies SET visibility = 'removed', updated_at = ? WHERE reply_id = ?").run(
    now.toISOString(),
    replyId,
  );
}

// ---------- Input checks ----------

export const QUESTION_TITLE_MIN_LENGTH = 10;
export const QUESTION_TITLE_MAX_LENGTH = 150;
export const QUESTION_DETAILS_MAX_LENGTH = 5000;
export const FAQ_DETAILS_MAX_LENGTH = 1000;
export const ANSWER_MIN_LENGTH = 10;
export const ANSWER_MAX_LENGTH = 5000;
export const REPLY_MIN_LENGTH = 2;
export const REPLY_MAX_LENGTH = 2000;

export type QuestionText = { title: string; details: string | null };

/** The title and details of a question or FAQ entry (FAQ details are shorter). */
export function checkQuestionText(
  body: Record<string, unknown>,
  kind: QuestionKind,
): { values: QuestionText; errors: FieldErrors } {
  const errors: FieldErrors = {};
  const title = cleanText(body.title, false);
  const details = cleanText(body.details, true);
  const titleProblem = checkText(title, {
    min: QUESTION_TITLE_MIN_LENGTH,
    max: QUESTION_TITLE_MAX_LENGTH,
    multiline: false,
    empty: "Write your question.",
    tooShort: `Use at least ${QUESTION_TITLE_MIN_LENGTH} characters so others understand the question.`,
    what: "question",
  });
  const detailsProblem = checkText(details, {
    min: 0,
    max: kind === "faq" ? FAQ_DETAILS_MAX_LENGTH : QUESTION_DETAILS_MAX_LENGTH,
    multiline: true,
    empty: "",
    what: "text",
  });
  if (titleProblem !== null) {
    errors.title = titleProblem;
  }
  if (detailsProblem !== null) {
    errors.details = detailsProblem;
  }
  return {
    values: { title: title, details: details === "" ? null : details },
    errors: errors,
  };
}

const CHOOSE_SEMESTER = "Choose a semester from the list.";

/** A new discussion question. Whether the semester is this course's is checked afterwards. */
export function checkNewQuestion(body: Record<string, unknown>): {
  values: QuestionText & { offeringId: number | null };
  errors: FieldErrors;
} {
  const text = checkQuestionText(body, "discussion");
  const offering = optionalId(body.offeringId);
  if (!offering.valid) {
    text.errors.offeringId = CHOOSE_SEMESTER;
  }
  return {
    values: { title: text.values.title, details: text.values.details, offeringId: offering.id },
    errors: text.errors,
  };
}

export function checkAnswerText(body: Record<string, unknown>): {
  values: { body: string };
  errors: FieldErrors;
} {
  const text = cleanText(body.body, true);
  const problem = checkText(text, {
    min: ANSWER_MIN_LENGTH,
    max: ANSWER_MAX_LENGTH,
    multiline: true,
    empty: "Write your answer.",
    what: "answer",
  });
  return { values: { body: text }, errors: problem === null ? {} : { body: problem } };
}

/** A new answer, with the optional semester it is based on. */
export function checkNewAnswer(body: Record<string, unknown>): {
  values: { body: string; offeringId: number | null };
  errors: FieldErrors;
} {
  const text = checkAnswerText(body);
  const offering = optionalId(body.offeringId);
  if (!offering.valid) {
    text.errors.offeringId = CHOOSE_SEMESTER;
  }
  return { values: { body: text.values.body, offeringId: offering.id }, errors: text.errors };
}

export function checkReplyText(body: Record<string, unknown>): {
  values: { body: string };
  errors: FieldErrors;
} {
  const text = cleanText(body.body, true);
  const problem = checkText(text, {
    min: REPLY_MIN_LENGTH,
    max: REPLY_MAX_LENGTH,
    multiline: true,
    empty: "Write a reply.",
    what: "reply",
  });
  return { values: { body: text }, errors: problem === null ? {} : { body: problem } };
}
