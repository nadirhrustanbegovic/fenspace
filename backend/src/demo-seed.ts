// FICTIONAL DEMO DATA for tests and demos (FENSPACE_SEED=demo).
//
// - Only fills a database that has no programs yet, so it never touches real data.
// - Demo accounts use demo.* addresses; they sign in through the dev mailbox like anyone else.
// - Courses, professors and semesters are made up too; the semesters are dated around the
//   day the seed runs.
// - Never add real student, instructor or course records here.

import type { Db } from "./database.ts";
import { generatePublicId } from "./tokens.ts";

const FACULTIES = [
  { id: 1, code: "FENS", name: "Faculty of Engineering and Natural Sciences" },
  { id: 2, code: "BUS", name: "Faculty of Business (sample)" },
  { id: 3, code: "SOC", name: "Faculty of Social Sciences (sample)" },
];

const PROGRAMS = [
  { id: 1, facultyId: 1, name: "Architecture" },
  { id: 2, facultyId: 1, name: "Computer Engineering" },
  { id: 3, facultyId: 1, name: "Electrical and Electronics Engineering" },
  { id: 4, facultyId: 1, name: "Genetics and Bioengineering" },
  { id: 5, facultyId: 1, name: "Industrial Engineering" },
  { id: 6, facultyId: 1, name: "Mechanical Engineering" },
  { id: 7, facultyId: 1, name: "Software Engineering" },
  { id: 8, facultyId: 2, name: "Business Administration" },
  { id: 9, facultyId: 2, name: "Economics" },
  { id: 10, facultyId: 3, name: "International Relations" },
  { id: 11, facultyId: 3, name: "Psychology" },
];

export const DEMO_ACCOUNTS = [
  { key: "student", first: "Demo", last: "Student", programId: 2, year: 2, role: "student" },
  {
    key: "business",
    first: "Demo",
    last: "Business Student",
    programId: 8,
    year: 1,
    role: "student",
  },
  { key: "moderator", first: "Demo", last: "Moderator", programId: 7, year: 4, role: "moderator" },
  { key: "admin", first: "Demo", last: "Admin", programId: 3, year: null, role: "admin" },
];

// Fictional courses: the "X" in each code marks them as samples.
export const DEMO_COURSES = [
  { id: 1, code: "CSX101", title: "Introduction to Programming", programIds: [2, 7] },
  { id: 2, code: "CSX210", title: "Data Structures", programIds: [2, 7] },
  { id: 3, code: "MTX101", title: "Calculus I", programIds: [2, 3, 7] },
  { id: 4, code: "EEX201", title: "Circuit Theory", programIds: [3] },
  { id: 5, code: "BUX101", title: "Principles of Management", programIds: [8] },
  { id: 6, code: "CSX499", title: "Senior Project", programIds: [2, 7] },
];

const PROFESSORS = [
  { id: 1, first: "Ana", last: "Example" },
  { id: 2, first: "Mirza", last: "Sample" },
];

/** semester 1 is running today, semester 2 is the one before it. CSX499 has none (on purpose). */
export const DEMO_OFFERINGS = [
  { id: 1, courseId: 1, semesterId: 1, professorId: 1 },
  { id: 2, courseId: 1, semesterId: 2, professorId: 2 },
  { id: 3, courseId: 2, semesterId: 1, professorId: 2 },
  { id: 4, courseId: 3, semesterId: 1, professorId: null },
  { id: 5, courseId: 4, semesterId: 1, professorId: 1 },
  { id: 6, courseId: 5, semesterId: 1, professorId: null },
];

const DAY_MS = 24 * 60 * 60 * 1000;

function dateAfter(now: Date, days: number): string {
  return new Date(now.getTime() + days * DAY_MS).toISOString().slice(0, 10);
}

/**
 * Two semesters around today, so the demo always has a current and a past one: from July on
 * the current one is "Fall", before July "Spring".
 */
export function demoSemesters(now: Date) {
  const year = now.getUTCFullYear();
  const fall = now.getUTCMonth() >= 6;
  const current = fall
    ? { name: "Fall", academicYear: `${year}/${year + 1}` }
    : { name: "Spring", academicYear: `${year - 1}/${year}` };
  const previous = fall
    ? { name: "Spring", academicYear: `${year - 1}/${year}` }
    : { name: "Fall", academicYear: `${year - 1}/${year}` };
  return [
    {
      id: 1,
      name: current.name,
      academicYear: current.academicYear,
      startsOn: dateAfter(now, -30),
      endsOn: dateAfter(now, 90),
      weekCount: 15,
    },
    {
      id: 2,
      name: previous.name,
      academicYear: previous.academicYear,
      startsOn: dateAfter(now, -200),
      endsOn: dateAfter(now, -60),
      weekCount: 14,
    },
  ];
}

const SEEDED_AT = "2026-09-01T08:00:00.000Z";

/** A fictional overview for CSX101's current semester (offering 1). */
const DEMO_OVERVIEW = [
  {
    kind: "assessment",
    source: "official",
    sourceNote: "Sample syllabus (fictional)",
    items: [
      { component: "Final exam", weightPercent: 40 },
      { component: "Midterm exam", weightPercent: 30 },
      { component: "Lab assignments", weightPercent: 20 },
      { component: "Quizzes", weightPercent: 10 },
    ],
  },
  {
    kind: "attendance",
    source: "official",
    sourceNote: "Sample syllabus (fictional)",
    text: "Labs are mandatory. Missing more than three labs without an excuse affects your lab grade.",
  },
  {
    kind: "resources",
    source: "official",
    sourceNote: "Sample syllabus (fictional)",
    items: [
      "Required: Programming Basics, A. Example (sample edition)",
      "Recommended: The course's weekly lab sheets",
    ],
  },
  {
    kind: "advice",
    source: "student",
    sourceNote: "Reported by students (fictional)",
    text: "Start the lab assignments early and bring questions to the lab sessions.",
  },
];

/** Fictional FAQ entries for CSX101, added by the demo moderator. */
const DEMO_FAQ = [
  {
    title: "How is the course assessed?",
    details: "Which parts count towards the final grade, and how much?",
    answer:
      "Check the overview tab for the weights from the syllabus. Labs count every week, so keep up with them.",
  },
  { title: "Is the final exam cumulative?", details: null, answer: null },
];

function demoAccountId(db: Db, key: string): number {
  const row = db
    .prepare("SELECT student_id FROM students WHERE username = ?")
    .get(`demo.${key}`) as {
    student_id: number;
  };
  return row.student_id;
}

function seedDemoQa(db: Db): void {
  db.prepare(
    "INSERT INTO course_overviews (offering_id, sections, updated_at) VALUES (?, ?, ?)",
  ).run(1, JSON.stringify(DEMO_OVERVIEW), SEEDED_AT);
  const moderatorId = demoAccountId(db, "moderator");
  const answererId = demoAccountId(db, "business");
  DEMO_FAQ.forEach((entry) => {
    const question = db
      .prepare(
        `INSERT INTO questions (course_id, offering_id, kind, student_id, question, details,
          created_at, visibility, updated_at)
        VALUES (1, NULL, 'faq', ?, ?, ?, ?, 'visible', ?)`,
      )
      .run(moderatorId, entry.title, entry.details, SEEDED_AT, SEEDED_AT);
    if (entry.answer !== null) {
      db.prepare(
        `INSERT INTO answers (question_id, student_id, offering_id, answer_text, created_at,
          visibility, updated_at)
        VALUES (?, ?, 2, ?, ?, 'visible', ?)`,
      ).run(Number(question.lastInsertRowid), answererId, entry.answer, SEEDED_AT, SEEDED_AT);
    }
  });
}

/** Returns true when it added the demo data, false when the database already had programs. */
export function seedDemoData(db: Db, emailDomain: string, now: Date): boolean {
  if (db.prepare("SELECT major_id FROM majors").all().length > 0) {
    return false;
  }

  db.exec("BEGIN");
  try {
    DEMO_COURSES.forEach((course) => {
      db.prepare("INSERT INTO courses (course_id, course_name, course_code) VALUES (?, ?, ?)").run(
        course.id,
        course.title,
        course.code,
      );
      course.programIds.forEach((programId) => {
        db.prepare("INSERT INTO major_courses (major_id, course_id) VALUES (?, ?)").run(
          programId,
          course.id,
        );
      });
    });
    PROFESSORS.forEach((professor) => {
      db.prepare(
        "INSERT INTO professors (professor_id, first_name, last_name) VALUES (?, ?, ?)",
      ).run(professor.id, professor.first, professor.last);
    });
    demoSemesters(now).forEach((semester) => {
      db.prepare(
        `INSERT INTO semesters (semester_id, semester_name, academic_year, starts_on, ends_on,
          week_count)
        VALUES (?, ?, ?, ?, ?, ?)`,
      ).run(
        semester.id,
        semester.name,
        semester.academicYear,
        semester.startsOn,
        semester.endsOn,
        semester.weekCount,
      );
    });
    DEMO_OFFERINGS.forEach((offering) => {
      db.prepare(
        `INSERT INTO course_offerings (offering_id, course_id, professor_id, semester_id)
        VALUES (?, ?, ?, ?)`,
      ).run(offering.id, offering.courseId, offering.professorId, offering.semesterId);
    });
    FACULTIES.forEach((faculty) => {
      db.prepare(
        "INSERT INTO faculties (faculty_id, faculty_name, faculty_code) VALUES (?, ?, ?)",
      ).run(faculty.id, faculty.name, faculty.code);
    });
    PROGRAMS.forEach((program) => {
      db.prepare("INSERT INTO majors (major_id, major_name, faculty_id) VALUES (?, ?, ?)").run(
        program.id,
        program.name,
        program.facultyId,
      );
    });
    DEMO_ACCOUNTS.forEach((account) => {
      db.prepare(
        `INSERT INTO students (first_name, last_name, username, email, password_hash, major_id,
          year_of_study, registration_date, role, status, email_verified_at, public_id,
          activity_seen_at)
        VALUES (?, ?, ?, ?, NULL, ?, ?, ?, ?, 'active', ?, ?, NULL)`,
      ).run(
        account.first,
        account.last,
        `demo.${account.key}`,
        `demo.${account.key}@${emailDomain}`,
        account.programId,
        account.year,
        SEEDED_AT,
        account.role,
        SEEDED_AT,
        generatePublicId(),
      );
    });
    seedDemoQa(db);
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
  return true;
}
