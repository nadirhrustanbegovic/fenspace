import "server-only";
import * as z from "zod";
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
import type { Db } from "./db";
import {
  fromDbId,
  joinName,
  periodFromSemester,
  toDbId,
  weekId,
  type SemesterRow,
} from "./mapping";

interface Snapshot {
  faculties: Faculty[];
  programs: Map<string, Program>;
  /** Sorted by course code. */
  courses: Course[];
  courseById: Map<string, Course>;
  /** Newest first. */
  periods: AcademicPeriod[];
  periodById: Map<string, AcademicPeriod>;
  weekCounts: Map<string, number>;
  offeringById: Map<string, CourseOffering>;
  /** Newest semester first. */
  offeringsByCourse: Map<string, CourseOffering[]>;
  instructors: Map<string, Instructor>;
}

interface OverviewRow {
  sections: unknown;
  updated_at: Date;
}

const sourceFields = { source: z.enum(["official", "student"]), sourceNote: z.string() };
const overviewSectionsSchema = z.array(
  z.discriminatedUnion("kind", [
    z.object({
      kind: z.literal("assessment"),
      items: z.array(z.object({ component: z.string(), weightPercent: z.number() })),
      ...sourceFields,
    }),
    z.object({ kind: z.literal("attendance"), text: z.string(), ...sourceFields }),
    z.object({ kind: z.literal("advice"), text: z.string(), ...sourceFields }),
    z.object({ kind: z.literal("resources"), items: z.array(z.string()), ...sourceFields }),
  ]),
);

/**
 * Course catalog from the team database: faculties, majors (programs), courses,
 * major_courses, professors (instructors), semesters (periods) and course_offerings.
 *
 * The catalog is small and only changes when someone edits it, so it is read in one go and
 * kept for `cacheTtlMs` (edits show up within that time). Overviews are read on demand.
 */
export class MysqlCatalogRepository implements CatalogRepository {
  private cache: { loadedAt: number; snapshot: Promise<Snapshot> } | null = null;

  constructor(
    private readonly db: Db,
    private readonly options: { cacheTtlMs: number },
  ) {}

  async listFaculties(): Promise<Faculty[]> {
    return structuredClone((await this.snapshot()).faculties);
  }

  async listPrograms(): Promise<Program[]> {
    return structuredClone([...(await this.snapshot()).programs.values()]);
  }

  async getProgram(id: string): Promise<Program | null> {
    return copyOrNull((await this.snapshot()).programs.get(id));
  }

  async listCourses(query: CourseQuery = {}): Promise<Course[]> {
    const search = query.search ? foldForSearch(query.search.trim()) : "";
    const { courses } = await this.snapshot();
    return structuredClone(
      courses
        .filter((course) => !query.programId || course.programIds.includes(query.programId))
        .filter(
          (course) =>
            !search ||
            foldForSearch(course.code).includes(search) ||
            foldForSearch(course.title).includes(search),
        ),
    );
  }

  async getCourse(id: string): Promise<Course | null> {
    return copyOrNull((await this.snapshot()).courseById.get(id));
  }

  async listPeriods(): Promise<AcademicPeriod[]> {
    return structuredClone((await this.snapshot()).periods);
  }

  async listOfferings(courseId: string): Promise<CourseOffering[]> {
    return structuredClone((await this.snapshot()).offeringsByCourse.get(courseId) ?? []);
  }

  async getOffering(id: string): Promise<CourseOffering | null> {
    return copyOrNull((await this.snapshot()).offeringById.get(id));
  }

  async listWeeks(offeringId: string): Promise<CourseWeek[]> {
    const snapshot = await this.snapshot();
    const offering = snapshot.offeringById.get(offeringId);
    const count = offering ? (snapshot.weekCounts.get(offering.periodId) ?? 0) : 0;
    return Array.from({ length: count }, (_, index) => ({
      id: weekId(offeringId, index + 1),
      offeringId,
      weekNumber: index + 1,
      topic: null,
    }));
  }

  async listInstructors(ids: readonly string[]): Promise<Instructor[]> {
    const { instructors } = await this.snapshot();
    return ids.flatMap((id) => {
      const instructor = instructors.get(id);
      return instructor ? [{ ...instructor }] : [];
    });
  }

  async getCourseOverview(offeringId: string): Promise<CourseOverview | null> {
    const id = toDbId(offeringId);
    if (id === null) return null;
    const [row] = await this.db.select<OverviewRow>(
      "SELECT sections, updated_at FROM course_overviews WHERE offering_id = ?",
      [id],
    );
    if (!row) return null;
    const raw = typeof row.sections === "string" ? safeJson(row.sections) : row.sections;
    const sections = overviewSectionsSchema.safeParse(raw);
    if (!sections.success) {
      console.error(`[mysql] course_overviews row ${id} has an invalid "sections" value; ignored.`);
      return null;
    }
    return { offeringId, sections: sections.data, updatedAt: row.updated_at };
  }

  async listAllInstructors(): Promise<Instructor[]> {
    const { instructors } = await this.snapshot();
    return [...instructors.values()]
      .map((instructor) => ({ ...instructor }))
      .sort((a, b) => a.displayName.localeCompare(b.displayName, "en"));
  }

  async updatePeriod(
    id: string,
    changes: { startsOn: string; endsOn: string; weekCount: number },
  ): Promise<AcademicPeriod | null> {
    const semesterId = toDbId(id);
    if (semesterId === null) return null;
    await this.db.run(
      "UPDATE semesters SET starts_on = ?, ends_on = ?, week_count = ? WHERE semester_id = ?",
      [changes.startsOn, changes.endsOn, changes.weekCount, semesterId],
    );
    this.invalidate();
    return copyOrNull((await this.snapshot()).periodById.get(id));
  }

  async createOffering(input: {
    courseId: string;
    periodId: string;
    instructorId: string | null;
  }): Promise<CourseOffering> {
    const courseId = toDbId(input.courseId);
    const semesterId = toDbId(input.periodId);
    const professorId = input.instructorId === null ? null : toDbId(input.instructorId);
    if (courseId === null || semesterId === null || (input.instructorId && professorId === null)) {
      throw new Error("An offering needs a valid course, semester and (optional) professor.");
    }
    const result = await this.db.run(
      "INSERT INTO course_offerings (course_id, professor_id, semester_id) VALUES (?, ?, ?)",
      [courseId, professorId, semesterId],
    );
    this.invalidate();
    const offering = (await this.snapshot()).offeringById.get(fromDbId(result.insertId));
    if (!offering) throw new Error("The new offering could not be read back.");
    return structuredClone(offering);
  }

  async setOfferingInstructor(
    id: string,
    instructorId: string | null,
  ): Promise<CourseOffering | null> {
    const offeringId = toDbId(id);
    const professorId = instructorId === null ? null : toDbId(instructorId);
    if (offeringId === null || (instructorId !== null && professorId === null)) return null;
    await this.db.run("UPDATE course_offerings SET professor_id = ? WHERE offering_id = ?", [
      professorId,
      offeringId,
    ]);
    this.invalidate();
    return copyOrNull((await this.snapshot()).offeringById.get(id));
  }

  async saveCourseOverview(
    offeringId: string,
    sections: CourseOverviewSection[],
    at: Date,
  ): Promise<CourseOverview> {
    const id = toDbId(offeringId);
    if (id === null) throw new Error(`Invalid offering: ${offeringId}`);
    await this.db.run(
      "INSERT INTO course_overviews (offering_id, sections, updated_at) VALUES (?, ?, ?) " +
        "ON DUPLICATE KEY UPDATE sections = VALUES(sections), updated_at = VALUES(updated_at)",
      [id, JSON.stringify(sections), at],
    );
    return { offeringId, sections: structuredClone(sections), updatedAt: at };
  }

  /** After a write, the next read loads the catalog again. */
  private invalidate(): void {
    this.cache = null;
  }

  private snapshot(): Promise<Snapshot> {
    const now = Date.now();
    if (this.cache && now - this.cache.loadedAt < this.options.cacheTtlMs) {
      return this.cache.snapshot;
    }
    const snapshot = this.load();
    const entry = { loadedAt: now, snapshot };
    this.cache = entry;
    // A failed load (database down) must not be cached.
    snapshot.catch(() => {
      if (this.cache === entry) this.cache = null;
    });
    return snapshot;
  }

  private async load(): Promise<Snapshot> {
    const [
      facultyRows,
      majorRows,
      courseRows,
      linkRows,
      professorRows,
      semesterRows,
      offeringRows,
    ] = await Promise.all([
      this.db.select<{ faculty_id: number; faculty_name: string; faculty_code: string }>(
        "SELECT faculty_id, faculty_name, faculty_code FROM faculties",
      ),
      this.db.select<{ major_id: number; major_name: string; faculty_id: number }>(
        "SELECT major_id, major_name, faculty_id FROM majors",
      ),
      this.db.select<{ course_id: number; course_name: string; course_code: string | null }>(
        "SELECT course_id, course_name, course_code FROM courses",
      ),
      this.db.select<{ major_id: number; course_id: number }>(
        "SELECT major_id, course_id FROM major_courses ORDER BY major_id",
      ),
      this.db.select<{ professor_id: number; first_name: string; last_name: string }>(
        "SELECT professor_id, first_name, last_name FROM professors",
      ),
      this.db.select<SemesterRow>(
        "SELECT semester_id, semester_name, academic_year, starts_on, ends_on, week_count FROM semesters",
      ),
      this.db.select<{
        offering_id: number;
        course_id: number;
        professor_id: number | null;
        semester_id: number;
      }>(
        "SELECT offering_id, course_id, professor_id, semester_id FROM course_offerings " +
          "WHERE course_id IS NOT NULL AND semester_id IS NOT NULL ORDER BY offering_id",
      ),
    ]);

    const faculties: Faculty[] = facultyRows.map((row) => ({
      id: fromDbId(row.faculty_id),
      code: row.faculty_code,
      name: row.faculty_name,
    }));
    const programs = new Map<string, Program>(
      majorRows.map((row) => [
        fromDbId(row.major_id),
        { id: fromDbId(row.major_id), facultyId: fromDbId(row.faculty_id), name: row.major_name },
      ]),
    );

    const programIdsByCourse = new Map<string, string[]>();
    for (const link of linkRows) {
      const courseId = fromDbId(link.course_id);
      programIdsByCourse.set(courseId, [
        ...(programIdsByCourse.get(courseId) ?? []),
        fromDbId(link.major_id),
      ]);
    }
    // Courses have no faculty column; they belong to the faculty of their programs.
    const fallbackFacultyId = faculties[0]?.id ?? "";
    const courses: Course[] = courseRows
      .map((row) => {
        const id = fromDbId(row.course_id);
        const programIds = programIdsByCourse.get(id) ?? [];
        return {
          id,
          code: row.course_code?.trim() ?? "",
          title: row.course_name.trim(),
          description: null,
          facultyId: programs.get(programIds[0] ?? "")?.facultyId ?? fallbackFacultyId,
          programIds,
        };
      })
      .sort((a, b) => a.code.localeCompare(b.code, "en"));

    const periodById = new Map<string, AcademicPeriod>();
    const weekCounts = new Map<string, number>();
    for (const row of semesterRows) {
      const mapped = periodFromSemester(row);
      if (!mapped) continue;
      periodById.set(mapped.period.id, mapped.period);
      weekCounts.set(mapped.period.id, mapped.weekCount);
    }
    const periods = [...periodById.values()].sort((a, b) => b.startsOn.localeCompare(a.startsOn));

    const courseById = new Map(courses.map((course) => [course.id, course]));
    const offeringById = new Map<string, CourseOffering>();
    for (const row of offeringRows) {
      const offering: CourseOffering = {
        id: fromDbId(row.offering_id),
        courseId: fromDbId(row.course_id),
        periodId: fromDbId(row.semester_id),
        section: null,
        instructorIds: row.professor_id === null ? [] : [fromDbId(row.professor_id)],
      };
      if (courseById.has(offering.courseId) && periodById.has(offering.periodId)) {
        offeringById.set(offering.id, offering);
      }
    }
    const startOf = (offering: CourseOffering) => periodById.get(offering.periodId)?.startsOn ?? "";
    const offeringsByCourse = new Map<string, CourseOffering[]>();
    for (const offering of offeringById.values()) {
      offeringsByCourse.set(offering.courseId, [
        ...(offeringsByCourse.get(offering.courseId) ?? []),
        offering,
      ]);
    }
    for (const list of offeringsByCourse.values()) {
      list.sort((a, b) => startOf(b).localeCompare(startOf(a)));
    }

    const instructors = new Map<string, Instructor>(
      professorRows.map((row) => [
        fromDbId(row.professor_id),
        { id: fromDbId(row.professor_id), displayName: joinName(row.first_name, row.last_name) },
      ]),
    );

    return {
      faculties,
      programs,
      courses,
      courseById,
      periods,
      periodById,
      weekCounts,
      offeringById,
      offeringsByCourse,
      instructors,
    };
  }
}

function copyOrNull<T>(value: T | undefined): T | null {
  return value === undefined ? null : structuredClone(value);
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}
