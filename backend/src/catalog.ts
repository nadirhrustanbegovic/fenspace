// The course catalog: courses, the programs they belong to, semesters, offerings (a course in
// one semester) and professors. Each table is read on its own and combined in code, without
// joins, ORDER BY or LIMIT (D-44). The catalog is small (a few hundred courses), so reading it
// per request is fast with SQLite.

import { joinName } from "./accounts.ts";
import type { Db } from "./database.ts";

export type Course = { id: number; code: string; title: string; programIds: number[] };

export type Period = {
  id: number;
  /** "Fall 2026/27" */
  label: string;
  /** Calendar dates, "YYYY-MM-DD". */
  startsOn: string;
  endsOn: string;
  weekCount: number;
};

export type Offering = {
  id: number;
  courseId: number;
  periodId: number;
  professorId: number | null;
};

export type PeriodStatus = "current" | "past" | "upcoming";

export type Catalog = {
  /** Sorted by course code. */
  courses: Course[];
  courseById: Record<number, Course>;
  periodById: Record<number, Period>;
  offerings: Offering[];
  professorNames: Record<number, string>;
};

/** At most this many teaching weeks per semester, whatever the table says. */
export const MAX_WEEKS = 30;

type SemesterRow = {
  semester_id: number;
  semester_name: string | null;
  academic_year: string | null;
  starts_on: string | null;
  ends_on: string | null;
  week_count: number | null;
};

const TERMS = ["fall", "spring", "summer"];

/**
 * The usual IUS calendar (D-31), for semester rows without dates or a week count.
 * "first" and "second" are the two years of "2026/2027".
 */
const TERM_DEFAULTS: Record<
  string,
  { label: string; start: string; end: string; startYear: number; endYear: number; weeks: number }
> = {
  fall: { label: "Fall", start: "10-01", end: "01-31", startYear: 0, endYear: 1, weeks: 15 },
  spring: { label: "Spring", start: "02-16", end: "06-30", startYear: 1, endYear: 1, weeks: 14 },
  summer: { label: "Summer", start: "07-01", end: "09-15", startYear: 1, endYear: 1, weeks: 6 },
};

/** A semesters row ("Fall", "2026/2027") as a period. Rows that can't be read are skipped. */
export function periodFromSemester(row: SemesterRow): Period | null {
  const term = (row.semester_name ?? "").trim().toLowerCase();
  const years = /^(\d{4})\s*\/\s*(\d{4})$/.exec((row.academic_year ?? "").trim());
  if (TERMS.indexOf(term) === -1 || years === null) {
    return null;
  }
  const defaults = TERM_DEFAULTS[term];
  const bothYears = [years[1], years[2]];
  let weekCount = row.week_count ?? defaults.weeks;
  weekCount = Math.min(Math.max(Math.trunc(weekCount), 0), MAX_WEEKS);
  return {
    id: row.semester_id,
    label: `${defaults.label} ${years[1]}/${years[2].slice(2)}`,
    startsOn: row.starts_on ?? `${bothYears[defaults.startYear]}-${defaults.start}`,
    endsOn: row.ends_on ?? `${bothYears[defaults.endYear]}-${defaults.end}`,
    weekCount: weekCount,
  };
}

/** today is "YYYY-MM-DD"; dates in this form compare correctly as text. */
export function periodStatus(period: Period, today: string): PeriodStatus {
  if (today < period.startsOn) {
    return "upcoming";
  }
  if (today > period.endsOn) {
    return "past";
  }
  return "current";
}

export function loadCatalog(db: Db): Catalog {
  const courseRows = db
    .prepare("SELECT course_id, course_name, course_code FROM courses")
    .all() as { course_id: number; course_name: string; course_code: string | null }[];
  const linkRows = db.prepare("SELECT major_id, course_id FROM major_courses").all() as {
    major_id: number;
    course_id: number;
  }[];
  const semesterRows = db
    .prepare(
      "SELECT semester_id, semester_name, academic_year, starts_on, ends_on, week_count FROM semesters",
    )
    .all() as SemesterRow[];
  const offeringRows = db
    .prepare("SELECT offering_id, course_id, professor_id, semester_id FROM course_offerings")
    .all() as {
    offering_id: number;
    course_id: number | null;
    professor_id: number | null;
    semester_id: number | null;
  }[];
  const professorRows = db
    .prepare("SELECT professor_id, first_name, last_name FROM professors")
    .all() as { professor_id: number; first_name: string; last_name: string }[];

  const courseById: Record<number, Course> = {};
  const courses = courseRows.map((row) => {
    const course: Course = {
      id: row.course_id,
      code: (row.course_code ?? "").trim(),
      title: row.course_name.trim(),
      programIds: [],
    };
    courseById[course.id] = course;
    return course;
  });
  courses.sort((a, b) => a.code.localeCompare(b.code, "en") || a.id - b.id);
  linkRows.forEach((link) => {
    const course = courseById[link.course_id];
    if (course && course.programIds.indexOf(link.major_id) === -1) {
      course.programIds.push(link.major_id);
    }
  });

  const periodById: Record<number, Period> = {};
  semesterRows.forEach((row) => {
    const period = periodFromSemester(row);
    if (period !== null) {
      periodById[period.id] = period;
    }
  });

  // Offerings without a known course or semester can't be shown.
  const offerings: Offering[] = [];
  offeringRows.forEach((row) => {
    if (row.course_id === null || row.semester_id === null) {
      return;
    }
    if (courseById[row.course_id] && periodById[row.semester_id]) {
      offerings.push({
        id: row.offering_id,
        courseId: row.course_id,
        periodId: row.semester_id,
        professorId: row.professor_id,
      });
    }
  });

  const professorNames: Record<number, string> = {};
  professorRows.forEach((row) => {
    professorNames[row.professor_id] = joinName(row.first_name, row.last_name);
  });

  return { courses, courseById, periodById, offerings, professorNames };
}

/** The course's offerings, newest semester first. */
export function offeringsOf(catalog: Catalog, courseId: number): Offering[] {
  return catalog.offerings
    .filter((offering) => offering.courseId === courseId)
    .sort((a, b) => {
      const aStart = catalog.periodById[a.periodId].startsOn;
      const bStart = catalog.periodById[b.periodId].startsOn;
      return bStart.localeCompare(aStart) || b.id - a.id;
    });
}

export function findOffering(catalog: Catalog, offeringId: number): Offering | null {
  const found = catalog.offerings.find((offering) => offering.id === offeringId);
  return found ?? null;
}

// ---------- What the pages show ----------

export type DirectoryEntry = {
  id: number;
  code: string;
  title: string;
  programIds: number[];
  /** Label of the newest semester the course has, if any. */
  latestSemester: string | null;
  noteCount: number;
  /** Whether the signed-in student follows the course. */
  following: boolean;
};

/**
 * Every course, by code, with its newest semester, number of visible notes and whether the
 * student follows it (followedIds). Notes in weeks a semester no longer has don't count (D-51).
 */
export function listDirectory(db: Db, catalog: Catalog, followedIds: number[]): DirectoryEntry[] {
  const noteCounts: Record<number, number> = {};
  const visibleNotes = db
    .prepare("SELECT offering_id, week_number FROM notes WHERE visibility = 'visible'")
    .all() as { offering_id: number; week_number: number }[];
  const courseOfOffering: Record<number, number> = {};
  const weeksOfOffering: Record<number, number> = {};
  catalog.offerings.forEach((offering) => {
    courseOfOffering[offering.id] = offering.courseId;
    weeksOfOffering[offering.id] = catalog.periodById[offering.periodId].weekCount;
  });
  visibleNotes.forEach((note) => {
    const courseId = courseOfOffering[note.offering_id];
    if (courseId !== undefined && note.week_number <= weeksOfOffering[note.offering_id]) {
      noteCounts[courseId] = (noteCounts[courseId] ?? 0) + 1;
    }
  });

  return catalog.courses.map((course) => {
    const latest = offeringsOf(catalog, course.id)[0];
    return {
      id: course.id,
      code: course.code,
      title: course.title,
      programIds: course.programIds,
      latestSemester: latest ? catalog.periodById[latest.periodId].label : null,
      noteCount: noteCounts[course.id] ?? 0,
      following: followedIds.indexOf(course.id) !== -1,
    };
  });
}

export type OfferingOption = {
  id: number;
  label: string;
  status: PeriodStatus;
  instructorNames: string[];
  weekCount: number;
};

export type CourseContext = {
  /** following: whether the signed-in student follows the course (D-40). */
  course: { id: number; code: string; title: string; following: boolean };
  /** Newest semester first. */
  offerings: OfferingOption[];
  /** The requested semester, or the default one; null when the course has no semesters. */
  selected: OfferingOption | null;
};

/**
 * The semester to show when none is chosen: the one running today, otherwise the most recent
 * one that has started, otherwise the earliest upcoming one. Options are newest first.
 */
export function pickDefaultOffering(
  options: OfferingOption[],
  startsOn: Record<number, string>,
  today: string,
): OfferingOption | null {
  const current = options.find((option) => option.status === "current");
  if (current) {
    return current;
  }
  const started = options.find((option) => startsOn[option.id] <= today);
  if (started) {
    return started;
  }
  return options.length > 0 ? options[options.length - 1] : null;
}

/**
 * A course with its semesters. Null when the course doesn't exist, or when a semester was
 * requested that isn't one of this course's.
 */
export function getCourseContext(
  catalog: Catalog,
  courseId: number,
  requestedOfferingId: number | null,
  today: string,
  following = false,
): CourseContext | null {
  const course = catalog.courseById[courseId];
  if (!course) {
    return null;
  }
  const startsOn: Record<number, string> = {};
  const options = offeringsOf(catalog, courseId).map((offering) => {
    const period = catalog.periodById[offering.periodId];
    startsOn[offering.id] = period.startsOn;
    const professor =
      offering.professorId === null ? undefined : catalog.professorNames[offering.professorId];
    return {
      id: offering.id,
      label: period.label,
      status: periodStatus(period, today),
      instructorNames: professor ? [professor] : [],
      weekCount: period.weekCount,
    };
  });

  let selected: OfferingOption | null;
  if (requestedOfferingId === null) {
    selected = pickDefaultOffering(options, startsOn, today);
  } else {
    selected = options.find((option) => option.id === requestedOfferingId) ?? null;
    if (selected === null) {
      return null;
    }
  }
  return {
    course: { id: course.id, code: course.code, title: course.title, following: following },
    offerings: options,
    selected: selected,
  };
}
