import type { ContentTarget, LeaderboardPeriod } from "./types.ts";

// Addresses of the course pages. Every value comes from the URL path and is read with
// useParams() (R3 11), so the semester is part of the path, not a ?query.

export type CourseSection = "notes" | "qa";

/** /courses/12/notes, or /courses/12/notes/340 for one semester. */
export function coursePath(
  courseId: number | string,
  section: CourseSection,
  offeringId?: number | string | null,
): string {
  const base = `/courses/${courseId}/${section}`;
  return offeringId ? `${base}/${offeringId}` : base;
}

/** /courses/12/notes/340/weeks/3 */
export function weekPath(courseId: number, offeringId: number, weekNumber: number): string {
  return `${coursePath(courseId, "notes", offeringId)}/weeks/${weekNumber}`;
}

/** /courses/12/notes/340/upload, or .../weeks/3/upload with the week chosen. */
export function uploadPath(courseId: number, offeringId: number, weekNumber?: number): string {
  return weekNumber
    ? `${weekPath(courseId, offeringId, weekNumber)}/upload`
    : `${coursePath(courseId, "notes", offeringId)}/upload`;
}

/** The note's PDF: opens in the browser, or downloads with download=true. */
export function noteFileUrl(noteId: number, download = false): string {
  return `/api/notes/${noteId}/file${download ? "?download=1" : ""}`;
}

/**
 * The API address of a course page's data, with the semester if the URL names one, and any
 * other query values ("sort=popular&page=2").
 */
export function courseApiUrl(
  courseId: string,
  part: string,
  offeringId?: string,
  query?: string,
): string {
  const values: string[] = [];
  if (offeringId) {
    values.push(`offering=${encodeURIComponent(offeringId)}`);
  }
  if (query) {
    values.push(query);
  }
  return `/api/courses/${encodeURIComponent(courseId)}${part}${
    values.length > 0 ? `?${values.join("&")}` : ""
  }`;
}

export type QaTab = "overview" | "faq" | "discussion";

/** /courses/12/qa/340 (overview), /courses/12/qa/340/faq or /courses/12/qa/340/discussion */
export function qaPath(courseId: number, offeringId: number | null, tab: QaTab): string {
  const base = coursePath(courseId, "qa", offeringId);
  return tab === "overview" || offeringId === null ? base : `${base}/${tab}`;
}

/** /courses/12/qa/340/ask */
export function askPath(courseId: number, offeringId: number): string {
  return `${coursePath(courseId, "qa", offeringId)}/ask`;
}

/** /questions/57 */
export function questionPath(questionId: number): string {
  return `/questions/${questionId}`;
}

/** /people/<profile ID>, a student's public profile. */
export function profilePath(profileId: string): string {
  return `/people/${encodeURIComponent(profileId)}`;
}

/** /search, or /search/<words> with the query in the path. */
export function searchPath(query = ""): string {
  return query === "" ? "/search" : `/search/${encodeURIComponent(query)}`;
}

/** /contributors (this semester) or /contributors/all */
export function contributorsPath(period: LeaderboardPeriod): string {
  return period === "all" ? "/contributors/all" : "/contributors";
}

/**
 * The page that shows a post: the course, the note's week (at the note) or the question (at
 * the answer). The pages move to #note-… and #answer-… once loaded (focusLinkedPost).
 */
export function targetPath(target: ContentTarget): string {
  if (target.type === "course") {
    return coursePath(target.courseId, "notes");
  }
  if (target.type === "note") {
    return `${weekPath(target.courseId, target.offeringId, target.weekNumber)}#note-${target.noteId}`;
  }
  return target.answerId === null
    ? questionPath(target.questionId)
    : `${questionPath(target.questionId)}#answer-${target.answerId}`;
}

/** After a link to #answer-12 or #note-7, moves to that post (focus() scrolls to it, JS13 8). */
export function focusLinkedPost(): void {
  const hash = window.location.hash;
  if (hash.indexOf("#answer-") === 0 || hash.indexOf("#note-") === 0) {
    document.getElementById(hash.slice(1))?.focus();
  }
}

// ---------- Admin and moderation (phase 6) ----------

export type ModerationTab = "open" | "hidden" | "closed";

/** /admin/moderation (open reports), /admin/moderation/hidden or /admin/moderation/closed */
export function moderationPath(tab: ModerationTab): string {
  return tab === "open" ? "/admin/moderation" : `/admin/moderation/${tab}`;
}

/** /admin/users, or /admin/users/<words> with the search in the path. */
export function adminUsersPath(query = ""): string {
  return query === "" ? "/admin/users" : `/admin/users/${encodeURIComponent(query)}`;
}

/** /admin/audit, or /admin/audit/3 for a later page. */
export function auditPath(page: number): string {
  return page <= 1 ? "/admin/audit" : `/admin/audit/${page}`;
}

/** /admin/catalog/courses/12: the course's semesters and professors. */
export function adminCoursePath(courseId: number): string {
  return `/admin/catalog/courses/${courseId}`;
}

/** /admin/catalog/offerings/340/overview: the overview students see on the Q&A page. */
export function overviewEditPath(offeringId: number): string {
  return `/admin/catalog/offerings/${offeringId}/overview`;
}
