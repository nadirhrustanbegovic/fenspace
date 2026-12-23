import "server-only";
import { randomUUID } from "node:crypto";
import type {
  AcademicPeriod,
  Course,
  CourseOffering,
  CourseOverview,
  CourseOverviewSection,
  CourseWeek,
  Faculty,
  Instructor,
  Program,
} from "@/domain/catalog";
import { foldForSearch } from "@/domain/text";
import type { CatalogRepository, CourseQuery } from "@/server/ports";
import { clone, type MockStore } from "./store";

export class MockCatalogRepository implements CatalogRepository {
  constructor(private readonly store: MockStore) {}

  async listFaculties(): Promise<Faculty[]> {
    return [...this.store.faculties.values()].map(clone);
  }

  async listPrograms(): Promise<Program[]> {
    return [...this.store.programs.values()].map(clone);
  }

  async getProgram(id: string): Promise<Program | null> {
    const program = this.store.programs.get(id);
    return program ? clone(program) : null;
  }

  async listCourses(query: CourseQuery = {}): Promise<Course[]> {
    const search = query.search ? foldForSearch(query.search.trim()) : "";
    return [...this.store.courses.values()]
      .filter((course) => !query.programId || course.programIds.includes(query.programId))
      .filter(
        (course) =>
          !search ||
          foldForSearch(course.code).includes(search) ||
          foldForSearch(course.title).includes(search),
      )
      .sort((a, b) => a.code.localeCompare(b.code, "en"))
      .map(clone);
  }

  async getCourse(id: string): Promise<Course | null> {
    const course = this.store.courses.get(id);
    return course ? clone(course) : null;
  }

  async listPeriods(): Promise<AcademicPeriod[]> {
    return [...this.store.periods.values()]
      .sort((a, b) => b.startsOn.localeCompare(a.startsOn))
      .map(clone);
  }

  async listOfferings(courseId: string): Promise<CourseOffering[]> {
    const startOf = (offering: CourseOffering) =>
      this.store.periods.get(offering.periodId)?.startsOn ?? "";
    return [...this.store.offerings.values()]
      .filter((offering) => offering.courseId === courseId)
      .sort((a, b) => startOf(b).localeCompare(startOf(a)))
      .map(clone);
  }

  async getOffering(id: string): Promise<CourseOffering | null> {
    const offering = this.store.offerings.get(id);
    return offering ? clone(offering) : null;
  }

  async listWeeks(offeringId: string): Promise<CourseWeek[]> {
    return [...this.store.weeks.values()]
      .filter((week) => week.offeringId === offeringId)
      .sort((a, b) => a.weekNumber - b.weekNumber)
      .map(clone);
  }

  async getCourseOverview(offeringId: string): Promise<CourseOverview | null> {
    const overview = this.store.overviews.get(offeringId);
    return overview ? clone(overview) : null;
  }

  async listInstructors(ids: readonly string[]): Promise<Instructor[]> {
    return ids.flatMap((id) => {
      const instructor = this.store.instructors.get(id);
      return instructor ? [clone(instructor)] : [];
    });
  }

  async listAllInstructors(): Promise<Instructor[]> {
    return [...this.store.instructors.values()]
      .sort((a, b) => a.displayName.localeCompare(b.displayName, "en"))
      .map(clone);
  }

  async updatePeriod(
    id: string,
    changes: { startsOn: string; endsOn: string; weekCount: number },
  ): Promise<AcademicPeriod | null> {
    const period = this.store.periods.get(id);
    if (!period) return null;
    Object.assign(period, changes);
    for (const offering of this.store.offerings.values()) {
      if (offering.periodId === id) this.syncWeeks(offering.id, changes.weekCount);
    }
    return clone(period);
  }

  async createOffering(input: {
    courseId: string;
    periodId: string;
    instructorId: string | null;
  }): Promise<CourseOffering> {
    const offering: CourseOffering = {
      id: `off_${randomUUID()}`,
      courseId: input.courseId,
      periodId: input.periodId,
      section: null,
      instructorIds: input.instructorId ? [input.instructorId] : [],
    };
    this.store.offerings.set(offering.id, offering);
    this.syncWeeks(offering.id, this.store.periods.get(input.periodId)?.weekCount ?? 0);
    return clone(offering);
  }

  async setOfferingInstructor(
    id: string,
    instructorId: string | null,
  ): Promise<CourseOffering | null> {
    const offering = this.store.offerings.get(id);
    if (!offering) return null;
    offering.instructorIds = instructorId ? [instructorId] : [];
    return clone(offering);
  }

  async saveCourseOverview(
    offeringId: string,
    sections: CourseOverviewSection[],
    at: Date,
  ): Promise<CourseOverview> {
    const overview: CourseOverview = { offeringId, sections: clone(sections), updatedAt: at };
    this.store.overviews.set(offeringId, overview);
    return clone(overview);
  }

  /**
   * Weeks 1..count of an offering. Week IDs are derived from the number, so notes in weeks
   * that are dropped come back unchanged if the weeks are added again.
   */
  private syncWeeks(offeringId: string, count: number): void {
    const existing = new Map(
      [...this.store.weeks.values()]
        .filter((week) => week.offeringId === offeringId)
        .map((week) => [week.weekNumber, week]),
    );
    for (const [number, week] of existing) {
      if (number > count) this.store.weeks.delete(week.id);
    }
    for (let number = 1; number <= count; number += 1) {
      if (existing.has(number)) continue;
      const id = `${offeringId}_w${String(number).padStart(2, "0")}`;
      this.store.weeks.set(id, { id, offeringId, weekNumber: number, topic: null });
    }
  }
}
