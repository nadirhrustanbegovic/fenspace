import type {
  AcademicPeriod,
  Course,
  CourseOffering,
  CourseWeek,
  Faculty,
  Instructor,
  Program,
  Term,
} from "@/domain/catalog";
import { createHash } from "node:crypto";
import type { Account, Role } from "@/domain/identity";
import type { AuditEntry, Report } from "@/domain/moderation";
import type { Note } from "@/domain/notes";
import type { CourseOverview } from "@/domain/catalog";
import type { Answer, Question, Reply } from "@/domain/qa";
import type { DifficultyRating } from "@/domain/ratings";
import { createSamplePdf } from "./sample-pdf";
import { buildQaSeed } from "./seed-qa";

/*
 * FICTIONAL DEVELOPMENT DATA.
 *
 * - Course codes use an "X" suffix (CSX, MTX, EEX, ...) and instructors have placeholder
 *   names, so nothing here can be mistaken for real IUS information.
 * - Demo accounts use `demo.*` addresses and exist only in memory; no email is ever sent.
 * - Never add real student, instructor or course records to this file. Real data comes
 *   from the existing database through an approved adapter.
 */

export interface MockSeed {
  faculties: Faculty[];
  programs: Program[];
  instructors: Instructor[];
  periods: AcademicPeriod[];
  courses: Course[];
  offerings: CourseOffering[];
  weeks: CourseWeek[];
  accounts: Account[];
  notes: Note[];
  votes: SeedVote[];
  files: SeedFile[];
  overviews: CourseOverview[];
  questions: Question[];
  answers: Answer[];
  replies: Reply[];
  ratings: DifficultyRating[];
  follows: { userId: string; courseId: string; createdAt: Date }[];
  reports: Report[];
  audit: AuditEntry[];
}

export interface SeedVote {
  targetType: "note" | "question" | "answer" | "reply";
  targetId: string;
  voterId: string;
  createdAt: Date;
}

export interface SeedFile {
  key: string;
  bytes: Uint8Array;
  contentType: string;
}

export const DEMO_ACCOUNT_ID_PREFIX = "usr_demo_";
export const DEMO_EMAIL_DOMAIN = "student.ius.edu.ba";

const FACULTIES: Faculty[] = [
  { id: "fac_fens", code: "FENS", name: "Faculty of Engineering and Natural Sciences" },
  { id: "fac_business", code: "BUS", name: "Faculty of Business (sample)" },
  { id: "fac_social", code: "SOC", name: "Faculty of Social Sciences (sample)" },
  { id: "fac_other", code: "OTHER", name: "Other / not listed" },
];

const PROGRAMS: Program[] = [
  { id: "prg_arch", facultyId: "fac_fens", name: "Architecture" },
  { id: "prg_ce", facultyId: "fac_fens", name: "Computer Engineering" },
  { id: "prg_eee", facultyId: "fac_fens", name: "Electrical and Electronics Engineering" },
  { id: "prg_gbe", facultyId: "fac_fens", name: "Genetics and Bioengineering" },
  { id: "prg_ie", facultyId: "fac_fens", name: "Industrial Engineering" },
  { id: "prg_me", facultyId: "fac_fens", name: "Mechanical Engineering" },
  { id: "prg_se", facultyId: "fac_fens", name: "Software Engineering" },
  { id: "prg_ba", facultyId: "fac_business", name: "Business Administration" },
  { id: "prg_econ", facultyId: "fac_business", name: "Economics" },
  { id: "prg_ir", facultyId: "fac_social", name: "International Relations" },
  { id: "prg_psy", facultyId: "fac_social", name: "Psychology" },
  { id: "prg_unlisted", facultyId: "fac_other", name: "My program isn't listed" },
];

const INSTRUCTORS: Instructor[] = [
  { id: "ins_ada", displayName: "Dr. Ada Example" },
  { id: "ins_alan", displayName: "Prof. Alan Sample" },
  { id: "ins_grace", displayName: "Dr. Grace Placeholder" },
  { id: "ins_nikola", displayName: "Dr. Nikola Demo" },
  { id: "ins_marie", displayName: "Prof. Marie Fictional" },
  { id: "ins_emmy", displayName: "Dr. Emmy Mock" },
];

const PERIODS: AcademicPeriod[] = [
  {
    id: "per_2025_26_fall",
    academicYear: "2025/2026",
    term: "fall",
    label: "Fall 2025/26",
    startsOn: "2025-10-01",
    endsOn: "2026-01-31",
    weekCount: 15,
  },
  {
    id: "per_2025_26_spring",
    academicYear: "2025/2026",
    term: "spring",
    label: "Spring 2025/26",
    startsOn: "2026-02-16",
    endsOn: "2026-06-30",
    weekCount: 14,
  },
  {
    id: "per_2026_27_fall",
    academicYear: "2026/2027",
    term: "fall",
    label: "Fall 2026/27",
    startsOn: "2026-10-01",
    endsOn: "2027-01-31",
    weekCount: 15,
  },
];

const FENS_ALL = ["prg_arch", "prg_ce", "prg_eee", "prg_gbe", "prg_ie", "prg_me", "prg_se"];
const FENS_ENGINEERING = ["prg_ce", "prg_se", "prg_eee", "prg_me", "prg_ie"];

function course(
  id: string,
  code: string,
  title: string,
  programIds: string[],
  summary: string,
): Course {
  return {
    id,
    code,
    title,
    description: `Fictional sample course for development. ${summary}`,
    facultyId: "fac_fens",
    programIds,
  };
}

const COURSES: Course[] = [
  course(
    "crs_csx101",
    "CSX 101",
    "Introduction to Programming",
    ["prg_ce", "prg_se"],
    "Problem solving with a first programming language: variables, control flow, functions and basic data structures.",
  ),
  course(
    "crs_csx202",
    "CSX 202",
    "Data Structures and Algorithms",
    ["prg_ce", "prg_se"],
    "Lists, trees, graphs, hashing, sorting and an introduction to algorithm analysis.",
  ),
  course(
    "crs_csx305",
    "CSX 305",
    "Database Systems",
    ["prg_ce", "prg_se"],
    "Relational modelling, SQL, normalization, transactions and indexing.",
  ),
  course(
    "crs_mtx101",
    "MTX 101",
    "Calculus I",
    FENS_ALL,
    "Limits, derivatives, integrals and their applications.",
  ),
  course(
    "crs_mtx204",
    "MTX 204",
    "Linear Algebra",
    FENS_ENGINEERING,
    "Vectors, matrices, linear systems, eigenvalues and applications.",
  ),
  course(
    "crs_phx101",
    "PHX 101",
    "Physics I: Mechanics",
    ["prg_ce", "prg_eee", "prg_me", "prg_ie"],
    "Kinematics, Newton's laws, energy, momentum and rotation.",
  ),
  course(
    "crs_eex201",
    "EEX 201",
    "Circuit Analysis",
    ["prg_eee", "prg_ce"],
    "DC and AC circuits, network theorems and transient analysis.",
  ),
  course(
    "crs_mex220",
    "MEX 220",
    "Thermodynamics",
    ["prg_me"],
    "Energy, entropy, power cycles and the properties of pure substances.",
  ),
  course(
    "crs_iex310",
    "IEX 310",
    "Operations Research",
    ["prg_ie"],
    "Linear programming, network models and decision analysis.",
  ),
  course(
    "crs_gbx210",
    "GBX 210",
    "Molecular Biology",
    ["prg_gbe"],
    "DNA, gene expression, regulation and common laboratory techniques.",
  ),
];

function offering(courseId: string, periodId: string, instructorIds: string[]): CourseOffering {
  return {
    id: `off_${courseId.replace(/^crs_/, "")}_${periodId.replace(/^per_/, "")}`,
    courseId,
    periodId,
    section: null,
    instructorIds,
  };
}

const OFFERINGS: CourseOffering[] = [
  offering("crs_csx101", "per_2025_26_fall", ["ins_ada"]),
  offering("crs_csx101", "per_2026_27_fall", ["ins_ada", "ins_alan"]),
  offering("crs_csx202", "per_2025_26_spring", ["ins_grace"]),
  offering("crs_csx305", "per_2025_26_fall", ["ins_nikola"]),
  offering("crs_csx305", "per_2026_27_fall", ["ins_nikola"]),
  offering("crs_mtx101", "per_2025_26_fall", ["ins_emmy"]),
  offering("crs_mtx101", "per_2026_27_fall", ["ins_marie"]),
  offering("crs_mtx204", "per_2025_26_spring", ["ins_marie"]),
  offering("crs_phx101", "per_2026_27_fall", ["ins_emmy"]),
  offering("crs_eex201", "per_2026_27_fall", ["ins_alan"]),
  offering("crs_mex220", "per_2025_26_spring", ["ins_nikola"]),
  offering("crs_iex310", "per_2026_27_fall", ["ins_grace"]),
  offering("crs_gbx210", "per_2025_26_spring", ["ins_emmy"]),
];

/** Week counts are data, not a hard-coded rule: offerings may differ. */
const WEEKS_PER_TERM: Record<Term, number> = { fall: 15, spring: 14, summer: 6 };

const CSX101_TOPICS = [
  "Course overview and tooling",
  "Variables and types",
  "Control flow",
  "Functions",
  "Lists and loops",
  "Strings",
  "Midterm review",
  "Midterm week",
  "Dictionaries and sets",
  "Files and exceptions",
  "Classes and objects",
  "Recursion",
  "Testing basics",
  "Final project workshop",
  "Final review",
];

function weeksFor(offeringId: string, count: number, topics: readonly string[]): CourseWeek[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `${offeringId}_w${String(index + 1).padStart(2, "0")}`,
    offeringId,
    weekNumber: index + 1,
    topic: topics[index] ?? null,
  }));
}

const WEEKS: CourseWeek[] = OFFERINGS.flatMap((item) => {
  const term = PERIODS.find((period) => period.id === item.periodId)?.term ?? "fall";
  const topics = item.courseId === "crs_csx101" ? CSX101_TOPICS : [];
  return weeksFor(item.id, WEEKS_PER_TERM[term], topics);
});

const SEEDED_AT = new Date("2026-09-15T08:00:00.000Z");

/** Stable, random-looking public profile IDs for the fictional accounts. */
function seedPublicId(id: string): string {
  return createHash("sha256").update(`fenspace-mock-profile:${id}`).digest("hex").slice(0, 16);
}

function demoAccount(
  key: string,
  displayName: string,
  programId: string,
  yearOfStudy: number | null,
  role: Role,
): Account {
  return {
    id: `${DEMO_ACCOUNT_ID_PREFIX}${key}`,
    publicId: seedPublicId(`${DEMO_ACCOUNT_ID_PREFIX}${key}`),
    email: `demo.${key}@${DEMO_EMAIL_DOMAIN}`,
    displayName,
    programId,
    yearOfStudy,
    role,
    status: "active",
    emailVerifiedAt: SEEDED_AT,
    createdAt: SEEDED_AT,
  };
}

const ACCOUNTS: Account[] = [
  demoAccount("student", "Demo Student", "prg_ce", 2, "student"),
  demoAccount("business", "Demo Business Student", "prg_ba", 1, "student"),
  demoAccount("moderator", "Demo Moderator", "prg_se", 4, "moderator"),
  demoAccount("admin", "Demo Admin", "prg_eee", null, "admin"),
];

/** Fictional authors and voters for seed notes. They cannot sign in (no demo shortcut). */
const SAMPLE_ACCOUNTS: Account[] = [
  ["01", "Lena Sample", "prg_ce", 3],
  ["02", "Omar Example", "prg_se", 2],
  ["03", "Mia Placeholder", "prg_ce", 4],
  ["04", "Tarik Demo", "prg_eee", 2],
  ["05", "Sara Fictional", "prg_se", 3],
  ["06", "Kenan Mock", "prg_me", 1],
  ["07", "Ina Sample", "prg_ie", 2],
  ["08", "Adi Example", "prg_gbe", 3],
].map(([key, displayName, programId, yearOfStudy]) => ({
  id: `usr_sample_${key}`,
  publicId: seedPublicId(`usr_sample_${key}`),
  email: `sample.${key}@${DEMO_EMAIL_DOMAIN}`,
  displayName: String(displayName),
  programId: String(programId),
  yearOfStudy: Number(yearOfStudy),
  role: "student" as const,
  status: "active" as const,
  emailVerifiedAt: SEEDED_AT,
  createdAt: SEEDED_AT,
}));

/** Who votes, in order; an author never votes for their own note. */
const VOTER_POOL = [
  ...SAMPLE_ACCOUNTS.map((account) => account.id),
  "usr_demo_business",
  "usr_demo_moderator",
];

interface SeedNoteSpec {
  id: string;
  offeringId: string;
  week: number;
  authorId: string;
  title: string;
  description: string | null;
  votes: number;
  /** Hours after the start of the teaching week. */
  hour: number;
}

const NOTE_SPECS: SeedNoteSpec[] = [
  // CSX 101, current semester
  {
    id: "note_c101_w1_a",
    offeringId: "off_csx101_2026_27_fall",
    week: 1,
    authorId: "usr_sample_01",
    title: "Setting up Python and VS Code, step by step",
    description: "Screenshots for Windows and macOS, plus common installation errors.",
    votes: 6,
    hour: 30,
  },
  {
    id: "note_c101_w1_b",
    offeringId: "off_csx101_2026_27_fall",
    week: 1,
    authorId: "usr_sample_02",
    title: "Week 1 lecture notes",
    description: null,
    votes: 2,
    hour: 50,
  },
  {
    id: "note_c101_w2_a",
    offeringId: "off_csx101_2026_27_fall",
    week: 2,
    authorId: "usr_demo_student",
    title: "Variables and types cheat sheet",
    description: "One page, printable.",
    votes: 4,
    hour: 20,
  },
  {
    id: "note_c101_w2_b",
    offeringId: "off_csx101_2026_27_fall",
    week: 2,
    authorId: "usr_sample_03",
    title: "Type conversion examples",
    description: "Worked examples of int(), float() and str() with common mistakes.",
    votes: 4,
    hour: 40,
  },
  {
    id: "note_c101_w3_a",
    offeringId: "off_csx101_2026_27_fall",
    week: 3,
    authorId: "usr_sample_04",
    title: "Loops and conditionals summary",
    description: "Lecture summary with diagrams of while/for loops.",
    votes: 7,
    hour: 26,
  },
  {
    id: "note_c101_w3_b",
    offeringId: "off_csx101_2026_27_fall",
    week: 3,
    authorId: "usr_sample_05",
    title: "Practice problems with solutions",
    description: null,
    votes: 3,
    hour: 60,
  },
  {
    id: "note_c101_w3_c",
    offeringId: "off_csx101_2026_27_fall",
    week: 3,
    authorId: "usr_sample_06",
    title: "Handwritten notes (scanned)",
    description: "My own notes from the Tuesday lecture.",
    votes: 0,
    hour: 80,
  },
  {
    id: "note_c101_w4_a",
    offeringId: "off_csx101_2026_27_fall",
    week: 4,
    authorId: "usr_sample_02",
    title: "Functions: worked examples",
    description: null,
    votes: 5,
    hour: 30,
  },
  {
    id: "note_c101_w5_a",
    offeringId: "off_csx101_2026_27_fall",
    week: 5,
    authorId: "usr_sample_01",
    title: "Lists: lecture summary",
    description: null,
    votes: 1,
    hour: 34,
  },
  {
    id: "note_c101_w7_a",
    offeringId: "off_csx101_2026_27_fall",
    week: 7,
    authorId: "usr_sample_03",
    title: "Midterm review sheet",
    description: "Everything from weeks 1-6 on two pages.",
    votes: 8,
    hour: 12,
  },
  // CSX 101, previous year
  {
    id: "note_c101p_w1_a",
    offeringId: "off_csx101_2025_26_fall",
    week: 1,
    authorId: "usr_sample_05",
    title: "Intro lecture summary",
    description: null,
    votes: 3,
    hour: 30,
  },
  {
    id: "note_c101p_w2_a",
    offeringId: "off_csx101_2025_26_fall",
    week: 2,
    authorId: "usr_sample_06",
    title: "Variables notes",
    description: null,
    votes: 2,
    hour: 30,
  },
  // MTX 101, current semester
  {
    id: "note_m101_w1_a",
    offeringId: "off_mtx101_2026_27_fall",
    week: 1,
    authorId: "usr_sample_07",
    title: "Limits: key definitions",
    description: null,
    votes: 5,
    hour: 28,
  },
  {
    id: "note_m101_w2_a",
    offeringId: "off_mtx101_2026_27_fall",
    week: 2,
    authorId: "usr_sample_08",
    title: "Derivative rules table",
    description: "All the rules on one page.",
    votes: 6,
    hour: 28,
  },
  {
    id: "note_m101_w2_b",
    offeringId: "off_mtx101_2026_27_fall",
    week: 2,
    authorId: "usr_sample_01",
    title: "Derivatives practice set",
    description: null,
    votes: 1,
    hour: 70,
  },
  // CSX 202, previous spring
  {
    id: "note_c202_w1_a",
    offeringId: "off_csx202_2025_26_spring",
    week: 1,
    authorId: "usr_sample_04",
    title: "Big-O notation explained",
    description: null,
    votes: 4,
    hour: 30,
  },
];

const HOUR = 60 * 60 * 1000;
const WEEK = 7 * 24 * HOUR;

function buildNotes(): { notes: Note[]; votes: SeedVote[]; files: SeedFile[] } {
  const notes: Note[] = [];
  const votes: SeedVote[] = [];
  const files: SeedFile[] = [];

  for (const spec of NOTE_SPECS) {
    const offering = OFFERINGS.find((item) => item.id === spec.offeringId);
    const period = PERIODS.find((item) => item.id === offering?.periodId);
    const week = WEEKS.find(
      (item) => item.offeringId === spec.offeringId && item.weekNumber === spec.week,
    );
    const course = COURSES.find((item) => item.id === offering?.courseId);
    if (!offering || !period || !week || !course) throw new Error(`Invalid seed note ${spec.id}`);

    const createdAt = new Date(
      new Date(`${period.startsOn}T08:00:00.000Z`).getTime() +
        (spec.week - 1) * WEEK +
        spec.hour * HOUR,
    );
    const bytes = createSamplePdf(spec.title, [
      `${course.code} ${course.title}, ${period.label}, week ${spec.week}`,
      "Fictional sample note for FENSpace development.",
      spec.description ?? "",
    ]);
    const key = `notes/${spec.id}.pdf`;
    files.push({ key, bytes, contentType: "application/pdf" });
    notes.push({
      id: spec.id,
      courseId: course.id,
      offeringId: offering.id,
      weekId: week.id,
      authorId: spec.authorId,
      title: spec.title,
      description: spec.description,
      file: {
        storageKey: key,
        fileName: `${spec.title.replace(/[^A-Za-z0-9 -]/g, "").trim()}.pdf`,
        contentType: "application/pdf",
        sizeBytes: bytes.length,
      },
      visibility: "visible",
      createdAt,
      updatedAt: createdAt,
    });
    VOTER_POOL.filter((voterId) => voterId !== spec.authorId)
      .slice(0, spec.votes)
      .forEach((voterId, index) => {
        votes.push({
          targetType: "note",
          targetId: spec.id,
          voterId,
          createdAt: new Date(createdAt.getTime() + (index + 1) * HOUR),
        });
      });
  }
  return { notes, votes, files };
}

/** Returns a fresh deep copy, so every store starts from identical, independent data. */
export function buildSeed(): MockSeed {
  return structuredClone({
    faculties: FACULTIES,
    programs: PROGRAMS,
    instructors: INSTRUCTORS,
    periods: PERIODS,
    courses: COURSES,
    offerings: OFFERINGS,
    weeks: WEEKS,
    accounts: [...ACCOUNTS, ...SAMPLE_ACCOUNTS],
    ...seedContent(),
  });
}

/** Courses the demo accounts follow, so Home isn't empty in development. */
const FOLLOWS: [string, string[]][] = [
  ["usr_demo_student", ["crs_csx101", "crs_mtx101", "crs_phx101", "crs_eex201"]],
  ["usr_demo_business", ["crs_mtx101"]],
  ["usr_demo_moderator", ["crs_csx101", "crs_csx305"]],
  ["usr_demo_admin", ["crs_eex201"]],
];

/**
 * One note a moderator hid (with its audit entry) and two open reports, so the moderation
 * queue has something to show in development.
 */
function seedModeration(): {
  note: Note;
  file: SeedFile;
  reports: Report[];
  audit: AuditEntry[];
} {
  const hiddenAt = new Date("2026-11-20T09:00:00.000Z");
  const title = "Lab 3 solutions (all tasks)";
  const bytes = createSamplePdf(title, ["Fictional sample note for FENSpace development."]);
  const key = "notes/note_c101_w6_hidden.pdf";
  return {
    note: {
      id: "note_c101_w6_hidden",
      courseId: "crs_csx101",
      offeringId: "off_csx101_2026_27_fall",
      weekId: "off_csx101_2026_27_fall_w06",
      authorId: "usr_sample_06",
      title,
      description: "Complete answers for the graded lab.",
      file: {
        storageKey: key,
        fileName: "Lab 3 solutions.pdf",
        contentType: "application/pdf",
        sizeBytes: bytes.length,
      },
      visibility: "hidden",
      createdAt: new Date("2026-11-19T18:00:00.000Z"),
      updatedAt: hiddenAt,
    },
    file: { key, bytes, contentType: "application/pdf" },
    reports: [
      {
        id: "rep_seed_note_hidden",
        targetType: "note",
        targetId: "note_c101_w6_hidden",
        reporterId: "usr_sample_01",
        reason: "copyright",
        details: "These are the answers to a graded lab.",
        status: "resolved",
        createdAt: new Date("2026-11-19T20:00:00.000Z"),
        resolvedAt: hiddenAt,
        resolvedById: "usr_demo_moderator",
      },
      {
        id: "rep_seed_answer",
        targetType: "answer",
        targetId: "a_c101_midterm_3",
        reporterId: "usr_sample_04",
        reason: "inaccurate",
        details: "The midterm format changed this semester.",
        status: "open",
        createdAt: new Date("2026-11-26T10:00:00.000Z"),
        resolvedAt: null,
        resolvedById: null,
      },
      {
        id: "rep_seed_reply",
        targetType: "reply",
        targetId: "r_c101_python_2_2",
        reporterId: "usr_sample_07",
        reason: "other",
        details: null,
        status: "open",
        createdAt: new Date("2026-11-27T16:30:00.000Z"),
        resolvedAt: null,
        resolvedById: null,
      },
    ],
    audit: [
      {
        id: "aud_seed_1",
        actorId: "usr_demo_moderator",
        action: "content.hide",
        targetType: "note",
        targetId: "note_c101_w6_hidden",
        reason: "Full solutions to a graded lab (academic integrity).",
        details: { reports: 1 },
        createdAt: hiddenAt,
      },
    ],
  };
}

function seedContent() {
  const notes = buildNotes();
  const qa = buildQaSeed();
  const moderation = seedModeration();
  return {
    notes: [...notes.notes, moderation.note],
    files: [...notes.files, moderation.file],
    follows: FOLLOWS.flatMap(([userId, courseIds]) =>
      courseIds.map((courseId) => ({ userId, courseId, createdAt: SEEDED_AT })),
    ),
    reports: moderation.reports,
    audit: moderation.audit,
    votes: [...notes.votes, ...qa.votes],
    overviews: qa.overviews,
    questions: qa.questions,
    answers: qa.answers,
    replies: qa.replies,
    ratings: qa.ratings,
  };
}
