import "server-only";
import { noteWeekHref } from "@/lib/hrefs";
import type { CatalogRepository } from "@/server/ports";

/**
 * Resolves course codes and note links for lists that mix content from many courses
 * (activity, search, profiles, the moderation queue). Lookups are memoized per instance, so
 * create one per request.
 */
export class ContentLocator {
  private readonly courses = new Map<string, Promise<{ code: string; title: string } | null>>();
  private readonly weeks = new Map<string, Promise<Map<string, number>>>();

  constructor(private readonly catalog: CatalogRepository) {}

  async course(courseId: string): Promise<{ code: string; title: string } | null> {
    let course = this.courses.get(courseId);
    if (!course) {
      course = this.catalog
        .getCourse(courseId)
        .then((found) => (found ? { code: found.code, title: found.title } : null));
      this.courses.set(courseId, course);
    }
    return course;
  }

  async courseCode(courseId: string): Promise<string> {
    return (await this.course(courseId))?.code ?? "Course";
  }

  /** The week page a note appears on, or the course's notes if its week no longer exists. */
  async noteHref(note: { courseId: string; offeringId: string; weekId: string }): Promise<string> {
    const weekNumber = await this.weekNumber(note);
    return weekNumber
      ? noteWeekHref(note.courseId, note.offeringId, weekNumber)
      : `/courses/${encodeURIComponent(note.courseId)}/notes?offering=${encodeURIComponent(note.offeringId)}`;
  }

  async weekNumber(note: { offeringId: string; weekId: string }): Promise<number | null> {
    let weeks = this.weeks.get(note.offeringId);
    if (!weeks) {
      weeks = this.catalog
        .listWeeks(note.offeringId)
        .then((list) => new Map(list.map((week) => [week.id, week.weekNumber])));
      this.weeks.set(note.offeringId, weeks);
    }
    return (await weeks).get(note.weekId) ?? null;
  }
}
