import "server-only";
import {
  periodStatus,
  pickDefaultOffering,
  type AcademicPeriod,
  type Course,
  type CourseOverview,
  type PeriodStatus,
} from "@/domain/catalog";
import type { Viewer } from "@/domain/identity";
import { err, ok, type Result } from "@/domain/result";
import type { Clock } from "@/server/clock";
import type {
  CatalogRepository,
  CourseQuery,
  FollowRepository,
  NoteRepository,
} from "@/server/ports";

export interface CourseDirectoryEntry {
  id: string;
  code: string;
  title: string;
  /** Label of the most recent semester the course ran in, if any. */
  latestPeriodLabel: string | null;
  noteCount: number;
  /** Whether the viewer follows (takes) this course. */
  following: boolean;
}

/** The courses the viewer follows, shown on Home (D-40). */
export interface ViewerCourses {
  /** The viewer's program, for the "find your courses" link when nothing is followed. */
  programId: string;
  courses: CourseDirectoryEntry[];
}

export interface OfferingOption {
  id: string;
  periodId: string;
  label: string;
  status: PeriodStatus;
  instructorNames: string[];
}

export interface CourseContext {
  course: Course;
  /** Newest semester first. */
  offerings: OfferingOption[];
  /** The requested offering, or the default (current or most recent); null if none exist. */
  selected: OfferingOption | null;
  following: boolean;
}

/** Course browsing. Every method takes the viewer: browsing requires a signed-in student. */
export class CourseService {
  constructor(
    private readonly deps: {
      catalog: CatalogRepository;
      notes: NoteRepository;
      follows: FollowRepository;
      clock: Clock;
    },
  ) {}

  async listDirectory(viewer: Viewer, query: CourseQuery = {}): Promise<CourseDirectoryEntry[]> {
    const [courses, followed] = await Promise.all([
      this.deps.catalog.listCourses(query),
      this.followedIds(viewer),
    ]);
    return this.toEntries(courses, followed);
  }

  /** The courses the viewer follows, by course code. */
  async listViewerCourses(viewer: Viewer): Promise<ViewerCourses> {
    const followed = await this.followedIds(viewer);
    const courses = (
      await Promise.all([...followed].map((id) => this.deps.catalog.getCourse(id)))
    ).flatMap((course) => (course ? [course] : []));
    courses.sort((a, b) => a.code.localeCompare(b.code, "en"));
    return { programId: viewer.programId, courses: await this.toEntries(courses, followed) };
  }

  /** Idempotent: follows or unfollows a course. */
  async setFollow(
    viewer: Viewer,
    courseId: string,
    on: boolean,
  ): Promise<Result<{ following: boolean }, "not_found">> {
    if (!(await this.deps.catalog.getCourse(courseId))) return err("not_found");
    await this.deps.follows.setFollow({
      userId: viewer.id,
      courseId,
      on,
      at: this.deps.clock(),
    });
    return ok({ following: on });
  }

  private async followedIds(viewer: Viewer): Promise<Set<string>> {
    return new Set(await this.deps.follows.listFollowedCourseIds(viewer.id));
  }

  private async toEntries(
    courses: Course[],
    followed: ReadonlySet<string>,
  ): Promise<CourseDirectoryEntry[]> {
    const [periods, noteCounts, offeringsByCourse] = await Promise.all([
      this.periodsById(),
      this.deps.notes.countVisibleByCourse(courses.map((course) => course.id)),
      Promise.all(courses.map((course) => this.deps.catalog.listOfferings(course.id))),
    ]);
    return courses.map((course, index) => {
      const latest = offeringsByCourse[index]?.[0];
      return {
        id: course.id,
        code: course.code,
        title: course.title,
        latestPeriodLabel: latest ? (periods.get(latest.periodId)?.label ?? null) : null,
        noteCount: noteCounts.get(course.id) ?? 0,
        following: followed.has(course.id),
      };
    });
  }

  async getCourseContext(
    viewer: Viewer,
    courseId: string,
    requestedOfferingId?: string,
  ): Promise<CourseContext | null> {
    const course = await this.deps.catalog.getCourse(courseId);
    if (!course) return null;

    const [offerings, periods, followed] = await Promise.all([
      this.deps.catalog.listOfferings(courseId),
      this.periodsById(),
      this.followedIds(viewer),
    ]);
    const instructorIds = [...new Set(offerings.flatMap((offering) => offering.instructorIds))];
    const instructors = new Map(
      (await this.deps.catalog.listInstructors(instructorIds)).map((item) => [item.id, item]),
    );
    const today = this.today();

    const options: OfferingOption[] = offerings.flatMap((offering) => {
      const period = periods.get(offering.periodId);
      if (!period) return [];
      return [
        {
          id: offering.id,
          periodId: offering.periodId,
          label: offering.section ? `${period.label} · Section ${offering.section}` : period.label,
          status: periodStatus(period, today),
          instructorNames: offering.instructorIds.flatMap((id) => {
            const name = instructors.get(id)?.displayName;
            return name ? [name] : [];
          }),
        },
      ];
    });

    const selected =
      options.find((option) => option.id === requestedOfferingId) ??
      pickDefaultOffering(options, periods, today);
    return { course, offerings: options, selected, following: followed.has(course.id) };
  }

  /** Semester overview (assessment, attendance, resources, advice), if one exists. */
  async getOverview(_viewer: Viewer, offeringId: string): Promise<CourseOverview | null> {
    return this.deps.catalog.getCourseOverview(offeringId);
  }

  private async periodsById(): Promise<Map<string, AcademicPeriod>> {
    return new Map((await this.deps.catalog.listPeriods()).map((period) => [period.id, period]));
  }

  private today(): string {
    return this.deps.clock().toISOString().slice(0, 10);
  }
}
