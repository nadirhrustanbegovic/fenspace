import "server-only";
import type {
  AcademicPeriod,
  Course,
  CourseOffering,
  CourseOverview,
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
}
