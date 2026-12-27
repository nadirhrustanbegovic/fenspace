// Reports and moderation (D-41, D-51). Students report notes, questions, answers and replies.
// Nothing is hidden automatically: moderators review the queue and hide, restore or dismiss.
// Every moderator action needs a reason and is written to the audit log. Moderators never see
// who sent a report.
//
// Each table is read on its own and combined in code, without joins, ORDER BY or LIMIT (D-44).

import { findOffering, type Catalog } from "./catalog.ts";
import { questionTarget, type ContentTarget } from "./content.ts";
import type { Db } from "./database.ts";
import { findNote } from "./notes.ts";
import { peopleLookup, type Person } from "./people.ts";
import { findAnswer, findQuestion, findReply } from "./qa.ts";
import { contentKey } from "./reported.ts";
import { excerpt } from "./text.ts";
import { checkText, cleanText, toId, type FieldErrors } from "./validation.ts";

export type ContentType = "note" | "question" | "answer" | "reply";

export const CONTENT_TYPE_LABELS: Record<ContentType, string> = {
  note: "Note",
  question: "Question",
  answer: "Answer",
  reply: "Reply",
};

export type ReportReason = "inaccurate" | "inappropriate" | "copyright" | "sensitive" | "other";

export const REPORT_REASON_LABELS: Record<ReportReason, string> = {
  inaccurate: "Inaccurate or misleading",
  inappropriate: "Disrespectful or inappropriate",
  copyright: "Copyrighted, or not allowed to be shared",
  sensitive: "Private or sensitive information",
  other: "Something else",
};

export const REPORT_DETAILS_MAX_LENGTH = 500;
export const MODERATION_REASON_MIN_LENGTH = 3;
export const MODERATION_REASON_MAX_LENGTH = 500;
/** How many items each list of the moderation queue shows. */
export const QUEUE_LIMIT = 50;
/** Reports per student per hour (D-41). */
export const REPORTS_PER_HOUR = 10;
const PREVIEW_LENGTH = 400;

export function toContentType(value: unknown): ContentType | null {
  return value === "note" || value === "question" || value === "answer" || value === "reply"
    ? value
    : null;
}

function toReportReason(value: unknown): ReportReason | null {
  return typeof value === "string" && REPORT_REASON_LABELS[value as ReportReason] !== undefined
    ? (value as ReportReason)
    : null;
}

// ---------- Input ----------

export function checkReport(body: Record<string, unknown>): {
  reason: ReportReason | null;
  details: string | null;
  errors: FieldErrors;
} {
  const errors: FieldErrors = {};
  const reason = toReportReason(body.reason);
  if (reason === null) {
    errors.reason = "Choose a reason.";
  }
  const details = cleanText(body.details, true);
  const detailsProblem = checkText(details, {
    min: 0,
    max: REPORT_DETAILS_MAX_LENGTH,
    multiline: true,
    empty: "",
    what: "text",
  });
  if (detailsProblem !== null) {
    errors.details = detailsProblem;
  }
  return { reason: reason, details: details === "" ? null : details, errors: errors };
}

/** Every moderator and admin action needs a short reason, kept in the audit log. */
export function checkActionReason(body: Record<string, unknown>): {
  reason: string;
  errors: FieldErrors;
} {
  const reason = cleanText(body.reason, true);
  const problem = checkText(reason, {
    min: MODERATION_REASON_MIN_LENGTH,
    max: MODERATION_REASON_MAX_LENGTH,
    multiline: true,
    empty: "Give a short reason.",
    what: "reason",
  });
  return { reason: reason, errors: problem === null ? {} : { reason: problem } };
}

// ---------- The post a report or action is about ----------

export type ModerationTarget = {
  type: ContentType;
  id: number;
  authorId: number;
  /** visible, hidden (by a moderator) or removed (by the author). */
  visibility: string;
  courseId: number;
  /** Note or question title; for answers and replies, the question they belong to. */
  title: string;
  text: string | null;
  /** False when the post can't be shown even while visible: its question (or answer) is
   * hidden or removed, or its week was dropped from the semester. */
  parentsVisible: boolean;
  /** Where the post appears. */
  location: ContentTarget;
  /** Questions only. */
  locked: boolean;
};

/** The post, if it exists in a course of the catalog. Hidden and removed posts included. */
export function findTarget(
  db: Db,
  catalog: Catalog,
  type: ContentType,
  id: number,
): ModerationTarget | null {
  if (type === "note") {
    const note = findNote(db, id);
    const offering = note === null ? null : findOffering(catalog, note.offering_id);
    if (note === null || offering === null || !catalog.courseById[offering.courseId]) {
      return null;
    }
    return {
      type: type,
      id: id,
      authorId: note.student_id,
      visibility: note.visibility,
      courseId: offering.courseId,
      title: note.title,
      text: note.description,
      parentsVisible: note.week_number <= catalog.periodById[offering.periodId].weekCount,
      location: {
        type: "note",
        courseId: offering.courseId,
        offeringId: offering.id,
        weekNumber: note.week_number,
        noteId: note.note_id,
      },
      locked: false,
    };
  }

  // Questions, answers and replies: find the question at the top of the thread.
  let questionId = id;
  let answerId: number | null = null;
  let authorId = 0;
  let visibility = "";
  let text: string | null = null;
  let answerVisible = true;
  if (type === "reply") {
    const reply = findReply(db, id);
    const answer = reply === null ? null : findAnswer(db, reply.answer_id);
    if (reply === null || answer === null) {
      return null;
    }
    questionId = answer.question_id;
    answerId = answer.answer_id;
    authorId = reply.student_id;
    visibility = reply.visibility;
    text = reply.reply_text;
    // Replies under an answer its author removed stay readable; under a hidden one they don't.
    answerVisible = answer.visibility !== "hidden";
  } else if (type === "answer") {
    const answer = findAnswer(db, id);
    if (answer === null) {
      return null;
    }
    questionId = answer.question_id;
    answerId = answer.answer_id;
    authorId = answer.student_id;
    visibility = answer.visibility;
    text = answer.answer_text;
  }
  const question = findQuestion(db, questionId);
  if (question === null || question.course_id === null || !catalog.courseById[question.course_id]) {
    return null;
  }
  if (type === "question") {
    authorId = question.student_id;
    visibility = question.visibility;
    text = question.details;
  }
  return {
    type: type,
    id: id,
    authorId: authorId,
    visibility: visibility,
    courseId: question.course_id,
    title: question.question ?? "",
    text: text,
    parentsVisible: type === "question" || (question.visibility === "visible" && answerVisible),
    location: questionTarget(question.question_id, answerId),
    locked: question.locked_at !== null,
  };
}

/** Whether students can see the post: visible itself and inside visible parents. */
export function isShown(target: ModerationTarget): boolean {
  return target.visibility === "visible" && target.parentsVisible;
}

const VISIBILITY_UPDATES: Record<ContentType, string> = {
  note: "UPDATE notes SET visibility = ? WHERE note_id = ?",
  question: "UPDATE questions SET visibility = ? WHERE question_id = ?",
  answer: "UPDATE answers SET visibility = ? WHERE answer_id = ?",
  reply: "UPDATE replies SET visibility = ? WHERE reply_id = ?",
};

/**
 * Hides or restores a post. The edit time isn't touched, so restored posts aren't marked
 * "edited", and a hidden note keeps its file so it can be restored (D-18).
 */
export function setVisibility(
  db: Db,
  type: ContentType,
  id: number,
  visibility: "visible" | "hidden",
): void {
  db.prepare(VISIBILITY_UPDATES[type]).run(visibility, id);
}

// ---------- Reports ----------

type ReportRow = {
  report_id: number;
  target_type: string;
  target_id: number;
  reporter_id: number;
  reason: string;
  details: string | null;
  status: string;
  created_at: string;
  resolved_at: string | null;
  resolved_by: number | null;
};

const REPORT_COLUMNS =
  "report_id, target_type, target_id, reporter_id, reason, details, status, created_at, " +
  "resolved_at, resolved_by";

function openReportsOn(db: Db, type: ContentType, id: number): ReportRow[] {
  return db
    .prepare(
      `SELECT ${REPORT_COLUMNS} FROM reports
      WHERE target_type = ? AND target_id = ? AND status = 'open'`,
    )
    .all(type, id) as ReportRow[];
}

/**
 * Saves a report, unless the student already has an open one on the same post (checked first,
 * then inserted, D-44). Returns false when there was one already.
 */
export function createReport(
  db: Db,
  reporterId: number,
  type: ContentType,
  id: number,
  reason: ReportReason,
  details: string | null,
  now: Date,
): boolean {
  const already = openReportsOn(db, type, id).filter((row) => row.reporter_id === reporterId);
  if (already.length > 0) {
    return false;
  }
  db.prepare(
    `INSERT INTO reports (target_type, target_id, reporter_id, reason, details, status,
      created_at, resolved_at, resolved_by)
    VALUES (?, ?, ?, ?, ?, 'open', ?, NULL, NULL)`,
  ).run(type, id, reporterId, reason, details, now.toISOString());
  return true;
}

/** Closes every open report on a post. Returns how many were closed. */
export function closeReports(
  db: Db,
  type: ContentType,
  id: number,
  status: "resolved" | "dismissed",
  moderatorId: number,
  now: Date,
): number {
  const open = openReportsOn(db, type, id);
  if (open.length > 0) {
    db.prepare(
      `UPDATE reports SET status = ?, resolved_at = ?, resolved_by = ?
      WHERE target_type = ? AND target_id = ? AND status = 'open'`,
    ).run(status, now.toISOString(), moderatorId, type, id);
  }
  return open.length;
}

export function openReportCount(db: Db): number {
  return db.prepare("SELECT report_id FROM reports WHERE status = 'open'").all().length;
}

// ---------- The moderation queue ----------

export type ContentPreview = {
  type: ContentType;
  id: number;
  typeLabel: string;
  title: string;
  text: string | null;
  authorName: string;
  authorProfileId: string | null;
  courseCode: string;
  /** Where the post appears; null while students can't see it. */
  location: ContentTarget | null;
  /** Notes: the file, which moderators can open even while the note is hidden. */
  fileUrl: string | null;
  visibility: string;
  locked: boolean;
};

export type ReportSummary = {
  id: number;
  reasonLabel: string;
  details: string | null;
  createdAt: string;
};

export type OpenQueueItem = { key: string; preview: ContentPreview; reports: ReportSummary[] };

export type HiddenQueueItem = {
  key: string;
  preview: ContentPreview;
  hiddenAt: string;
  reason: string | null;
  hiddenByName: string | null;
};

export type ClosedReport = {
  id: number;
  preview: ContentPreview | null;
  reasonLabel: string;
  details: string | null;
  status: "resolved" | "dismissed";
  resolvedAt: string | null;
  resolvedByName: string | null;
};

export type ModerationQueue = {
  open: OpenQueueItem[];
  hidden: HiddenQueueItem[];
  closed: ClosedReport[];
  openReportCount: number;
  hiddenCount: number;
};

type HideEntry = { reason: string | null; actorId: number | null; createdAt: string };

/** The newest "content.hide" audit entry of each post, keyed "type:id". */
export function latestHides(db: Db): Record<string, HideEntry> {
  const rows = db
    .prepare(
      "SELECT audit_id, actor_id, target_type, target_id, reason, created_at FROM audit_log WHERE action = 'content.hide'",
    )
    .all() as {
    audit_id: number;
    actor_id: number | null;
    target_type: string;
    target_id: string;
    reason: string | null;
    created_at: string;
  }[];
  rows.sort((a, b) => a.audit_id - b.audit_id);
  const latest: Record<string, HideEntry> = {};
  rows.forEach((row) => {
    latest[`${row.target_type}:${row.target_id}`] = {
      reason: row.reason,
      actorId: row.actor_id,
      createdAt: row.created_at,
    };
  });
  return latest;
}

const HIDDEN_ID_QUERIES: Record<ContentType, string> = {
  note: "SELECT note_id AS id FROM notes WHERE visibility = 'hidden'",
  question: "SELECT question_id AS id FROM questions WHERE visibility = 'hidden'",
  answer: "SELECT answer_id AS id FROM answers WHERE visibility = 'hidden'",
  reply: "SELECT reply_id AS id FROM replies WHERE visibility = 'hidden'",
};
const CONTENT_TYPES: ContentType[] = ["note", "question", "answer", "reply"];

function hiddenRefs(db: Db): { type: ContentType; id: number }[] {
  const refs: { type: ContentType; id: number }[] = [];
  CONTENT_TYPES.forEach((type) => {
    const rows = db.prepare(HIDDEN_ID_QUERIES[type]).all() as { id: number }[];
    rows.forEach((row) => {
      refs.push({ type: type, id: row.id });
    });
  });
  return refs;
}

function labelOfReason(reason: string): string {
  const known = toReportReason(reason);
  return known === null ? "Something else" : REPORT_REASON_LABELS[known];
}

export function moderationQueue(db: Db, catalog: Catalog): ModerationQueue {
  const personOf = peopleLookup(db);
  const previews: Record<string, ContentPreview | null> = {};
  function previewOf(type: ContentType, id: number): ContentPreview | null {
    const key = contentKey(type, id);
    if (previews[key] === undefined) {
      const target = findTarget(db, catalog, type, id);
      previews[key] = target === null ? null : toPreview(target, personOf, catalog);
    }
    return previews[key];
  }

  const reports = db.prepare(`SELECT ${REPORT_COLUMNS} FROM reports`).all() as ReportRow[];
  reports.sort((a, b) => a.created_at.localeCompare(b.created_at) || a.report_id - b.report_id);

  // Open reports, grouped by post; the post waiting longest comes first.
  const groups: Record<string, ReportRow[]> = {};
  const groupOrder: string[] = [];
  let openCount = 0;
  reports.forEach((report) => {
    if (report.status !== "open" || toContentType(report.target_type) === null) {
      return;
    }
    openCount++;
    const key = contentKey(report.target_type, report.target_id);
    if (groups[key] === undefined) {
      groups[key] = [];
      groupOrder.push(key);
    }
    groups[key].push(report);
  });
  const open: OpenQueueItem[] = [];
  groupOrder.forEach((key) => {
    const first = groups[key][0];
    const preview = previewOf(first.target_type as ContentType, first.target_id);
    if (preview !== null && open.length < QUEUE_LIMIT) {
      open.push({
        key: key,
        preview: preview,
        reports: groups[key].map((report) => ({
          id: report.report_id,
          reasonLabel: labelOfReason(report.reason),
          details: report.details,
          createdAt: report.created_at,
        })),
      });
    }
  });

  // Hidden posts, newest hide first, with the reason the moderator gave.
  const hides = latestHides(db);
  const hidden: HiddenQueueItem[] = [];
  hiddenRefs(db).forEach((ref) => {
    const preview = previewOf(ref.type, ref.id);
    if (preview === null) {
      return;
    }
    const key = contentKey(ref.type, ref.id);
    const entry = hides[key];
    hidden.push({
      key: key,
      preview: preview,
      hiddenAt: entry === undefined ? "" : entry.createdAt,
      reason: entry === undefined ? null : entry.reason,
      hiddenByName:
        entry === undefined || entry.actorId === null ? null : personOf(entry.actorId).name,
    });
  });
  hidden.sort((a, b) => b.hiddenAt.localeCompare(a.hiddenAt) || b.key.localeCompare(a.key));

  // Closed reports, most recently closed first.
  const closed: ClosedReport[] = reports
    .filter((report) => report.status === "resolved" || report.status === "dismissed")
    .sort(
      (a, b) =>
        (b.resolved_at ?? "").localeCompare(a.resolved_at ?? "") || b.report_id - a.report_id,
    )
    .slice(0, QUEUE_LIMIT)
    .map((report) => {
      const type = toContentType(report.target_type);
      return {
        id: report.report_id,
        preview: type === null ? null : previewOf(type, report.target_id),
        reasonLabel: labelOfReason(report.reason),
        details: report.details,
        status: report.status === "dismissed" ? "dismissed" : "resolved",
        resolvedAt: report.resolved_at,
        resolvedByName: report.resolved_by === null ? null : personOf(report.resolved_by).name,
      };
    });

  return {
    open: open,
    hidden: hidden.slice(0, QUEUE_LIMIT),
    closed: closed,
    openReportCount: openCount,
    hiddenCount: hidden.length,
  };
}

function toPreview(
  target: ModerationTarget,
  personOf: (studentId: number) => Person,
  catalog: Catalog,
): ContentPreview {
  const author = personOf(target.authorId);
  return {
    type: target.type,
    id: target.id,
    typeLabel: CONTENT_TYPE_LABELS[target.type],
    title: target.title,
    text: excerpt(target.text, PREVIEW_LENGTH),
    authorName: author.name,
    authorProfileId: author.profileId,
    courseCode: catalog.courseById[target.courseId].code,
    location: isShown(target) ? target.location : null,
    fileUrl:
      target.type === "note" && target.visibility !== "removed"
        ? `/api/notes/${target.id}/file`
        : null,
    visibility: target.visibility,
    locked: target.locked,
  };
}

// ---------- The author's side ----------

export type HiddenPost = {
  key: string;
  type: ContentType;
  typeLabel: string;
  title: string;
  courseCode: string;
  hiddenAt: string;
  /** The moderator's reason, shown only to the author. */
  reason: string;
};

const AUTHOR_HIDDEN_QUERIES: Record<ContentType, string> = {
  note: "SELECT note_id AS id FROM notes WHERE student_id = ? AND visibility = 'hidden'",
  question:
    "SELECT question_id AS id FROM questions WHERE student_id = ? AND visibility = 'hidden'",
  answer: "SELECT answer_id AS id FROM answers WHERE student_id = ? AND visibility = 'hidden'",
  reply: "SELECT reply_id AS id FROM replies WHERE student_id = ? AND visibility = 'hidden'",
};

/** The student's posts a moderator hid, with the reason, for their own profile (D-41). */
export function hiddenPostsOf(db: Db, catalog: Catalog, studentId: number): HiddenPost[] {
  const hides = latestHides(db);
  const posts: HiddenPost[] = [];
  CONTENT_TYPES.forEach((type) => {
    const rows = db.prepare(AUTHOR_HIDDEN_QUERIES[type]).all(studentId) as { id: number }[];
    rows.forEach((row) => {
      const target = findTarget(db, catalog, type, row.id);
      if (target === null) {
        return;
      }
      const key = contentKey(type, row.id);
      const entry = hides[key];
      posts.push({
        key: key,
        type: type,
        typeLabel: CONTENT_TYPE_LABELS[type],
        title: target.title,
        courseCode: catalog.courseById[target.courseId].code,
        hiddenAt: entry === undefined ? "" : entry.createdAt,
        reason: entry === undefined || entry.reason === null ? "No reason given" : entry.reason,
      });
    });
  });
  return posts.sort((a, b) => b.hiddenAt.localeCompare(a.hiddenAt) || b.key.localeCompare(a.key));
}

/** A target ID from the URL, such as /moderation/answer/12/hide. */
export function targetFromParams(params: Record<string, unknown>): {
  type: ContentType;
  id: number;
} | null {
  const type = toContentType(params.targetType);
  const id = toId(params.targetId);
  return type === null || id === null ? null : { type: type, id: id };
}
