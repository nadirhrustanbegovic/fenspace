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

export interface CourseQuery {
  /** Matches course code or title, case- and diacritic-insensitive. */
  search?: string;
  programId?: string;
}

/**
 * Access to the course catalog. The existing university database is expected to
 * own this data; the adapter maps it onto these contracts without copying records.
 */
export interface CatalogRepository {
  listFaculties(): Promise<Faculty[]>;
  listPrograms(): Promise<Program[]>;
  getProgram(id: string): Promise<Program | null>;
  /** Sorted by course code. */
  listCourses(query?: CourseQuery): Promise<Course[]>;
  getCourse(id: string): Promise<Course | null>;
  /** Newest period first. */
  listPeriods(): Promise<AcademicPeriod[]>;
  /** Offerings of one course, newest period first. */
  listOfferings(courseId: string): Promise<CourseOffering[]>;
  getOffering(id: string): Promise<CourseOffering | null>;
  /** Weeks of one offering, by week number. */
  listWeeks(offeringId: string): Promise<CourseWeek[]>;
  /** Unknown IDs are skipped. */
  listInstructors(ids: readonly string[]): Promise<Instructor[]>;
  /**
   * Overview information for a semester (assessment, attendance, resources, advice).
   * Probably app-owned rather than in the university database; decided at discovery.
   */
  getCourseOverview(offeringId: string): Promise<CourseOverview | null>;

  // Admin writes (D-41): FENSpace's own catalog data only. Reads reflect them right away.

  /** Every instructor, sorted by name. */
  listAllInstructors(): Promise<Instructor[]>;
  updatePeriod(
    id: string,
    changes: { startsOn: string; endsOn: string; weekCount: number },
  ): Promise<AcademicPeriod | null>;
  createOffering(input: {
    courseId: string;
    periodId: string;
    instructorId: string | null;
  }): Promise<CourseOffering>;
  setOfferingInstructor(id: string, instructorId: string | null): Promise<CourseOffering | null>;
  saveCourseOverview(
    offeringId: string,
    sections: CourseOverviewSection[],
    at: Date,
  ): Promise<CourseOverview>;
}
