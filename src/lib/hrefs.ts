// Links built on the server (activity, search, profiles, moderation). Plain functions with no
// framework imports, so services and UI build the same URLs.

export function noteWeekHref(courseId: string, offeringId: string, weekNumber: number): string {
  return `/courses/${encodeURIComponent(courseId)}/notes/${weekNumber}?offering=${encodeURIComponent(offeringId)}`;
}

export function questionPageHref(questionId: string): string {
  return `/questions/${encodeURIComponent(questionId)}`;
}

export function courseNotesHref(courseId: string): string {
  return `/courses/${encodeURIComponent(courseId)}/notes`;
}

/** The question page, scrolled to one answer. */
export function answerHref(questionId: string, answerId: string): string {
  return `${questionPageHref(questionId)}#answer-${encodeURIComponent(answerId)}`;
}
