/**
 * Application-level catalog contracts. These describe what the app needs, not a
 * database schema: adapters map whatever the existing system stores onto them.
 * IDs are opaque strings so existing identifiers can be passed through unchanged.
 */

export interface Faculty {
  id: string;
  code: string;
  name: string;
}

export interface Program {
  id: string;
  facultyId: string;
  name: string;
}

/** Stable catalog identity, independent of any semester. */
export interface Course {
  id: string;
  code: string;
  title: string;
  description: string | null;
  facultyId: string;
  programIds: string[];
}

export interface Instructor {
  id: string;
  displayName: string;
}

export const TERMS = ["fall", "spring", "summer"] as const;
export type Term = (typeof TERMS)[number];

export interface AcademicPeriod {
  id: string;
  /** e.g. "2026/2027" */
  academicYear: string;
  term: Term;
  /** e.g. "Fall 2026/27" */
  label: string;
  /** Calendar dates, ISO `YYYY-MM-DD`. */
  startsOn: string;
  endsOn: string;
  /** Teaching weeks of every offering in this period. */
  weekCount: number;
}

/** A course as taught in one academic period (term-specific). */
export interface CourseOffering {
  id: string;
  courseId: string;
  periodId: string;
  section: string | null;
  /** One or more instructors; ratings are scoped to offering + instructor. */
  instructorIds: string[];
}

/** A teaching week within an offering. Week numbers are unique per offering. */
export interface CourseWeek {
  id: string;
  offeringId: string;
  weekNumber: number;
  topic: string | null;
}

/**
 * Where a piece of course information comes from. "official" means verified against an
 * official source such as the syllabus; "student" means reported by students.
 */
export type InformationSource = "official" | "student";

interface OverviewSectionBase {
  source: InformationSource;
  /** e.g. "Course syllabus, Fall 2026/27" or "Reported by students, Fall 2025/26". */
  sourceNote: string;
}

export type CourseOverviewSection =
  | (OverviewSectionBase & {
      kind: "assessment";
      items: { component: string; weightPercent: number }[];
    })
  | (OverviewSectionBase & { kind: "attendance" | "advice"; text: string })
  | (OverviewSectionBase & { kind: "resources"; items: string[] });

/** Semester-specific course information shown on the Q&A overview. */
export interface CourseOverview {
  offeringId: string;
  sections: CourseOverviewSection[];
  updatedAt: Date;
}

export interface ProgramGroup {
  facultyId: string;
  facultyName: string;
  programs: { id: string; name: string }[];
}

export type PeriodStatus = "current" | "past" | "upcoming";

/** `today` is an ISO date (YYYY-MM-DD); ISO dates compare correctly as strings. */
export function periodStatus(period: AcademicPeriod, today: string): PeriodStatus {
  if (today < period.startsOn) return "upcoming";
  if (today > period.endsOn) return "past";
  return "current";
}

/**
 * The offering to show when none is requested: the one running today, otherwise the most
 * recent one that has started, otherwise the earliest upcoming one.
 */
export function pickDefaultOffering<T extends { periodId: string }>(
  offerings: readonly T[],
  periods: ReadonlyMap<string, AcademicPeriod>,
  today: string,
): T | null {
  const withPeriod = offerings.flatMap((offering) => {
    const period = periods.get(offering.periodId);
    return period ? [{ offering, period }] : [];
  });
  const current = withPeriod.find(({ period }) => periodStatus(period, today) === "current");
  if (current) return current.offering;
  const started = withPeriod
    .filter(({ period }) => period.startsOn <= today)
    .sort((a, b) => b.period.startsOn.localeCompare(a.period.startsOn));
  if (started[0]) return started[0].offering;
  const upcoming = [...withPeriod].sort((a, b) =>
    a.period.startsOn.localeCompare(b.period.startsOn),
  );
  return upcoming[0]?.offering ?? null;
}

/** FENSpace focuses on FENS, so its programs are listed first. */
export const PRIMARY_FACULTY_CODE = "FENS";

export function groupProgramsByFaculty(
  faculties: readonly Faculty[],
  programs: readonly Program[],
  primaryFacultyCode: string = PRIMARY_FACULTY_CODE,
): ProgramGroup[] {
  const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, "en");
  const ordered = [...faculties].sort((a, b) => {
    if (a.code === primaryFacultyCode) return -1;
    if (b.code === primaryFacultyCode) return 1;
    return byName(a, b);
  });

  return ordered
    .map((faculty) => ({
      facultyId: faculty.id,
      facultyName: faculty.name,
      programs: programs
        .filter((program) => program.facultyId === faculty.id)
        .sort(byName)
        .map((program) => ({ id: program.id, name: program.name })),
    }))
    .filter((group) => group.programs.length > 0);
}
