import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  createPool,
  type Connection,
  type Pool,
  type ResultSetHeader,
  type RowDataPacket,
} from "mysql2/promise";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { toViewer, type Viewer } from "@/domain/identity";
import { createMockStore } from "@/server/adapters/mock";
import { createSamplePdf } from "@/server/adapters/mock/sample-pdf";
import { createMysqlAdapters, type MysqlAdapters } from "@/server/adapters/mysql";
import { poolOptions } from "@/server/adapters/mysql/db";
import { createServices } from "@/server/compose";
import type { AppConfig } from "@/server/load-config";
import { DuplicateEmailError } from "@/server/ports";
import type { IncomingFile } from "@/server/services/notes-service";
import {
  applyMigrations,
  BASE_SCHEMA_FILE,
  connect,
  grantRole,
  parseDatabaseUrl,
  quoteIdentifier,
  rollbackLatest,
} from "../../scripts/db/lib.mjs";

/*
 * Runs the MySQL adapters against a throwaway database built from db/base-schema.sql, a few
 * fictional catalog rows and db/migrations. Never point FENSPACE_TEST_DATABASE_URL at a
 * database you want to keep: it is dropped first.
 */

const FICTIONAL_CATALOG = `
  INSERT INTO faculties (faculty_id, faculty_name, faculty_code) VALUES (1, 'Faculty of Test Sciences', 'FTEST');
  INSERT INTO majors (major_id, major_name, faculty_id) VALUES (1, 'Test Engineering', 1), (2, 'Sample Studies', 1);
  INSERT INTO courses (course_id, course_name, course_code) VALUES
    (1, 'Introduction to Testing', 'TST101'), (2, 'Čvrsti Đaci Seminar', 'TST202'), (3, 'Course Without Code', NULL);
  INSERT INTO major_courses (major_id, course_id) VALUES (1, 1), (2, 1), (2, 2);
  INSERT INTO professors (professor_id, first_name, last_name) VALUES (1, 'Ada', 'Example'), (2, 'Bo', 'Placeholder');
  INSERT INTO semesters (semester_id, semester_name, academic_year) VALUES
    (1, 'Fall', '2026/2027'), (2, 'Spring', '2025/2026'), (3, 'Fall', '2025/2026'), (4, 'Winter', '2025/2026');
  INSERT INTO course_offerings (offering_id, course_id, professor_id, semester_id) VALUES (100, 1, 1, 3), (101, 1, 2, 3);
`;
const MIGRATIONS = [
  "0001_fenspace_integration",
  "0002_seed_fall_2026_offerings",
  "0003_profiles_following_moderation",
];
const NOW = "2026-12-14T10:00:00.000Z";

let admin: Connection;
let pool: Pool;
let data: MysqlAdapters;
let baseSchema: Record<string, string[]>;
let storageDir: string;

beforeAll(async () => {
  const url = process.env.FENSPACE_TEST_DATABASE_URL;
  if (!url) {
    throw new Error("Set FENSPACE_TEST_DATABASE_URL (e.g. in .env.local) to run the MySQL tests.");
  }
  const target = parseDatabaseUrl(url, "FENSPACE_TEST_DATABASE_URL");
  if (!/_test$/i.test(target.database)) {
    throw new Error("FENSPACE_TEST_DATABASE_URL must name a database ending in _test.");
  }

  const server = await connect(target, { selectDatabase: false });
  await server.query(`DROP DATABASE IF EXISTS ${quoteIdentifier(target.database)}`);
  await server.query(
    `CREATE DATABASE ${quoteIdentifier(target.database)} CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci`,
  );
  await server.end();

  admin = await connect(target);
  await admin.query(await readFile(BASE_SCHEMA_FILE, "utf8"));
  await admin.query(FICTIONAL_CATALOG);
  baseSchema = await schemaSnapshot(admin);

  pool = createPool(poolOptions(url));
  data = createMysqlAdapters({ pool, catalogCacheTtlMs: 0 });
  storageDir = await mkdtemp(path.join(tmpdir(), "fenspace-db-test-"));
});

afterAll(async () => {
  await pool?.end();
  await admin?.end();
  if (storageDir) await rm(storageDir, { recursive: true, force: true });
});

/** SHOW CREATE TABLE for every table, normalized so column and key order don't matter. */
async function schemaSnapshot(connection: Connection): Promise<Record<string, string[]>> {
  const [tables] = await connection.query<RowDataPacket[]>(
    "SELECT table_name AS name FROM information_schema.tables " +
      "WHERE table_schema = DATABASE() AND table_name <> 'fenspace_migrations' ORDER BY table_name",
  );
  const snapshot: Record<string, string[]> = {};
  for (const { name } of tables) {
    const [rows] = await connection.query<RowDataPacket[]>(`SHOW CREATE TABLE \`${name}\``);
    snapshot[name] = String(rows[0]?.["Create Table"])
      .replace(/ AUTO_INCREMENT=\d+/, "")
      .split("\n")
      .map((line) => line.trim().replace(/,$/, ""))
      .sort();
  }
  return snapshot;
}

async function scalar(sql: string, params: unknown[] = []): Promise<unknown> {
  const [rows] = await admin.query<RowDataPacket[]>(sql, params);
  return Object.values(rows[0] ?? {})[0];
}

async function student(local: string, programId = "1"): Promise<Viewer> {
  const at = new Date(NOW);
  const account = await data.accounts.create({
    email: `${local}@student.ius.edu.ba`,
    displayName: `Test ${local}`,
    programId,
    yearOfStudy: 2,
    emailVerifiedAt: at,
    createdAt: at,
  });
  return toViewer(account);
}

async function fallOffering(courseId: string): Promise<string> {
  const offerings = await data.catalog.listOfferings(courseId);
  const fall = offerings.find((offering) => offering.periodId === "1");
  if (!fall) throw new Error(`No Fall 2026/27 offering for course ${courseId}`);
  return fall.id;
}

describe("migrations", () => {
  it("apply, roll back to exactly the original schema, and apply again", async () => {
    const coursesBefore = await scalar("SELECT COUNT(*) FROM courses");
    expect(await applyMigrations(admin)).toEqual(MIGRATIONS);
    expect(await applyMigrations(admin)).toEqual([]);

    for (const name of [...MIGRATIONS].reverse()) {
      expect(await rollbackLatest(admin)).toBe(name);
    }
    expect(await rollbackLatest(admin)).toBeNull();
    expect(await schemaSnapshot(admin)).toEqual(baseSchema);
    expect(await scalar("SELECT COUNT(*) FROM course_offerings")).toBe(2);
    expect(await scalar("SELECT COUNT(*) FROM courses")).toBe(coursesBefore);

    expect(await applyMigrations(admin)).toEqual(MIGRATIONS);
  });

  it("gives existing students a public ID and dates accepted answers (0003)", async () => {
    expect(await rollbackLatest(admin)).toBe(MIGRATIONS[2]);
    const [inserted] = await admin.query<ResultSetHeader>(
      "INSERT INTO students (first_name, last_name, username, email, password_hash, major_id, " +
        "year_of_study, registration_date, email_verified_at, role, status) " +
        "VALUES ('Pre', 'Migration', 'pre.migration', 'pre.migration@student.ius.edu.ba', NULL, 1, 2, " +
        "'2026-09-01 08:00:00', '2026-09-01 08:00:00', 'student', 'active')",
    );
    const studentId = inserted.insertId;
    const [question] = await admin.query<ResultSetHeader>(
      "INSERT INTO questions (note_id, course_id, kind, student_id, question, created_at) " +
        "VALUES (NULL, 1, 'discussion', ?, 'Asked before 0003', '2026-10-01 10:00:00')",
      [studentId],
    );
    const [answer] = await admin.query<ResultSetHeader>(
      "INSERT INTO answers (question_id, student_id, answer_text, created_at) " +
        "VALUES (?, ?, 'Answered before 0003', '2026-10-02 09:30:00')",
      [question.insertId, studentId],
    );
    await admin.query("UPDATE questions SET accepted_answer_id = ? WHERE question_id = ?", [
      answer.insertId,
      question.insertId,
    ]);

    expect(await applyMigrations(admin)).toEqual([MIGRATIONS[2]]);
    const publicId = await scalar("SELECT public_id FROM students WHERE student_id = ?", [
      studentId,
    ]);
    expect(publicId).toMatch(/^[a-f0-9]{16}$/);
    expect(
      await scalar(
        "SELECT DATE_FORMAT(accepted_at, '%Y-%m-%d %H:%i') FROM questions WHERE question_id = ?",
        [question.insertId],
      ),
    ).toBe("2026-10-02 09:30");
    expect((await data.accounts.findByPublicId(String(publicId)))?.id).toBe(String(studentId));
  });

  it("fills semester dates and adds one Fall 2026/27 offering per course", async () => {
    const [rows] = await admin.query<RowDataPacket[]>(
      "SELECT semester_id, DATE_FORMAT(starts_on, '%Y-%m-%d') AS starts, week_count FROM semesters ORDER BY semester_id",
    );
    expect(rows.map((row) => [row.semester_id, row.starts, row.week_count])).toEqual([
      [1, "2026-10-01", 15],
      [2, "2026-02-16", 14],
      [3, "2025-10-01", 15],
      [4, null, null],
    ]);
    expect(
      await scalar(
        "SELECT COUNT(*) FROM course_offerings WHERE semester_id = 1 AND professor_id IS NULL",
      ),
    ).toBe(3);
  });

  it("fixes the answers author foreign key", async () => {
    expect(
      await scalar(
        "SELECT referenced_table_name FROM information_schema.key_column_usage " +
          "WHERE table_schema = DATABASE() AND constraint_name = 'answers_ibfk_2'",
      ),
    ).toBe("students");
  });
});

describe("catalog", () => {
  it("maps faculties, majors and courses", async () => {
    expect(await data.catalog.listFaculties()).toEqual([
      { id: "1", code: "FTEST", name: "Faculty of Test Sciences" },
    ]);
    expect((await data.catalog.listPrograms()).map((program) => program.name).sort()).toEqual([
      "Sample Studies",
      "Test Engineering",
    ]);
    const courses = await data.catalog.listCourses();
    expect(courses.map((course) => course.code)).toEqual(["", "TST101", "TST202"]);
    expect(await data.catalog.getCourse("1")).toMatchObject({
      title: "Introduction to Testing",
      facultyId: "1",
      programIds: ["1", "2"],
    });
  });

  it("searches without accents and filters by program", async () => {
    expect((await data.catalog.listCourses({ search: "cvrsti dac" })).map((c) => c.id)).toEqual([
      "2",
    ]);
    expect((await data.catalog.listCourses({ programId: "1" })).map((c) => c.id)).toEqual(["1"]);
  });

  it("lists semesters newest first and skips rows it can't read", async () => {
    await admin.query(
      "INSERT INTO semesters (semester_id, semester_name, academic_year) VALUES (5, 'Spring', '2026/2027')",
    );
    const periods = await data.catalog.listPeriods();
    expect(periods.map((period) => period.label)).toEqual([
      "Spring 2026/27",
      "Fall 2026/27",
      "Spring 2025/26",
      "Fall 2025/26",
    ]);
    // Added after the migration, without dates: the usual calendar applies.
    expect(periods[0]).toMatchObject({ startsOn: "2027-02-16", endsOn: "2027-06-30" });
  });

  it("lists offerings newest first, with their professor", async () => {
    const offerings = await data.catalog.listOfferings("1");
    expect(offerings.map((offering) => [offering.periodId, offering.instructorIds])).toEqual([
      ["1", []],
      ["3", ["1"]],
      ["3", ["2"]],
    ]);
    expect(await data.catalog.listInstructors(["2", "1", "nope"])).toEqual([
      { id: "2", displayName: "Bo Placeholder" },
      { id: "1", displayName: "Ada Example" },
    ]);
  });

  it("derives teaching weeks from the semester", async () => {
    const weeks = await data.catalog.listWeeks(await fallOffering("1"));
    expect(weeks).toHaveLength(15);
    expect(weeks[2]).toMatchObject({ weekNumber: 3, topic: null });
  });

  it("treats unknown or malformed IDs as not found", async () => {
    for (const id of ["999", "abc", "1; DROP TABLE courses", "-1"]) {
      expect(await data.catalog.getCourse(id)).toBeNull();
      expect(await data.catalog.getOffering(id)).toBeNull();
      expect(await data.catalog.listWeeks(id)).toEqual([]);
    }
  });

  it("reads course overviews and ignores malformed ones", async () => {
    const sections = [
      {
        kind: "assessment",
        source: "official",
        sourceNote: "Syllabus",
        items: [{ component: "Final", weightPercent: 60 }],
      },
      { kind: "advice", source: "student", sourceNote: "Students", text: "Start early." },
    ];
    await admin.query("INSERT INTO course_overviews (offering_id, sections) VALUES (100, ?)", [
      JSON.stringify(sections),
    ]);
    await admin.query("INSERT INTO course_overviews (offering_id, sections) VALUES (101, ?)", [
      JSON.stringify([{ kind: "unknown" }]),
    ]);
    expect((await data.catalog.getCourseOverview("100"))?.sections).toEqual(sections);
    expect(await data.catalog.getCourseOverview("101")).toBeNull();
    expect(await data.catalog.getCourseOverview("102")).toBeNull();
  });
});

describe("accounts", () => {
  it("creates passwordless students and finds them by ID and email", async () => {
    const created = await student("account.one");
    expect(created).toMatchObject({ displayName: "Test account.one", role: "student" });
    expect(
      await scalar("SELECT password_hash FROM students WHERE student_id = ?", [created.id]),
    ).toBeNull();
    expect((await data.accounts.findByEmail("ACCOUNT.ONE@student.ius.edu.ba"))?.id).toBe(
      created.id,
    );
    expect(await data.accounts.findById("usr_demo_student")).toBeNull();
    expect((await data.accounts.listByIds([created.id, "x", created.id])).length).toBe(1);
  });

  it("refuses a second account for the same email, even concurrently", async () => {
    const attempts = await Promise.allSettled(
      Array.from({ length: 5 }, () => student("account.twice")),
    );
    expect(attempts.filter((attempt) => attempt.status === "fulfilled")).toHaveLength(1);
    for (const attempt of attempts) {
      if (attempt.status === "rejected") expect(attempt.reason).toBeInstanceOf(DuplicateEmailError);
    }
  });

  it("finds a free username when the email's local part is taken", async () => {
    await admin.query(
      "INSERT INTO students (first_name, last_name, username, email, major_id) VALUES ('X', 'Y', 'taken.name', 'other@example.test', 1)",
    );
    const created = await student("taken.name");
    expect(
      await scalar("SELECT username FROM students WHERE student_id = ?", [created.id]),
    ).toMatch(/^taken\.name\.[0-9a-f]{6}$/);
  });

  it("reads roles and suspension from the table", async () => {
    const moderator = await student("account.moderator");
    await admin.query(
      "UPDATE students SET role = 'moderator', status = 'suspended' WHERE student_id = ?",
      [moderator.id],
    );
    expect(await data.accounts.findById(moderator.id)).toMatchObject({
      role: "moderator",
      status: "suspended",
    });
  });
});

describe("notes and votes", () => {
  it("stores notes per week and keeps removed ones out of lists", async () => {
    const author = await student("notes.author");
    const offeringId = await fallOffering("1");
    const note = await data.notes.create({
      courseId: "1",
      offeringId,
      weekId: `${offeringId}-3`,
      authorId: author.id,
      title: "Week 3 summary",
      description: null,
      file: {
        storageKey: "notes/fictional.pdf",
        fileName: "summary.pdf",
        contentType: "application/pdf",
        sizeBytes: 1234,
      },
      createdAt: new Date(NOW),
    });
    expect(note).toMatchObject({ courseId: "1", weekId: `${offeringId}-3`, visibility: "visible" });
    expect(note.file).toEqual({
      storageKey: "notes/fictional.pdf",
      fileName: "summary.pdf",
      contentType: "application/pdf",
      sizeBytes: 1234,
    });
    expect((await data.notes.listVisibleByWeek(`${offeringId}-3`)).map((n) => n.id)).toEqual([
      note.id,
    ]);
    expect(await data.notes.listVisibleByWeek(`${offeringId}-4`)).toEqual([]);
    expect((await data.notes.countVisibleByCourse(["1", "2"])).get("1")).toBe(1);

    const edited = await data.notes.updateDetails(note.id, {
      title: "Week 3, revised",
      description: "Now with examples",
      updatedAt: new Date("2026-12-14T11:00:00.000Z"),
    });
    expect(edited).toMatchObject({ title: "Week 3, revised", description: "Now with examples" });
    expect(edited?.updatedAt.toISOString()).toBe("2026-12-14T11:00:00.000Z");

    await data.notes.setVisibility(note.id, "removed", new Date(NOW));
    expect(await data.notes.listVisibleByOffering(offeringId)).toEqual([]);
    expect((await data.notes.getById(note.id))?.visibility).toBe("removed");
  });

  it("counts one vote per student, however often it is sent", async () => {
    const author = await student("votes.author");
    const voter = await student("votes.voter");
    const offeringId = await fallOffering("2");
    const note = await data.notes.create({
      courseId: "2",
      offeringId,
      weekId: `${offeringId}-1`,
      authorId: author.id,
      title: "Votes",
      description: null,
      file: {
        storageKey: "notes/votes.pdf",
        fileName: "votes.pdf",
        contentType: "application/pdf",
        sizeBytes: 1,
      },
      createdAt: new Date(NOW),
    });
    const vote = (on: boolean) =>
      data.votes.setVote({
        targetType: "note",
        targetId: note.id,
        voterId: voter.id,
        on,
        at: new Date(NOW),
      });

    await Promise.all(Array.from({ length: 10 }, () => vote(true)));
    expect((await data.votes.countVotes("note", [note.id])).get(note.id)).toBe(1);
    expect(await data.votes.listVotedTargets("note", voter.id, [note.id, "x"])).toEqual(
      new Set([note.id]),
    );
    await vote(false);
    await vote(false);
    expect(await data.votes.countVotes("note", [note.id])).toEqual(new Map());
  });
});

describe("Q&A", () => {
  it("stores questions, answers, replies, acceptance and promotion", async () => {
    const asker = await student("qa.asker");
    const helper = await student("qa.helper");
    const offeringId = await fallOffering("1");
    const at = new Date(NOW);

    const question = await data.qa.createQuestion({
      courseId: "1",
      offeringId,
      kind: "discussion",
      authorId: asker.id,
      title: "How is the midterm graded?",
      body: null,
      createdAt: at,
    });
    expect(question).toMatchObject({ courseId: "1", offeringId, kind: "discussion", body: null });
    expect((await data.qa.listQuestions("1", "discussion")).map((q) => q.id)).toContain(
      question.id,
    );

    const answer = await data.qa.createAnswer({
      questionId: question.id,
      authorId: helper.id,
      body: "Mostly problem solving.",
      offeringId: null,
      createdAt: at,
    });
    const reply = await data.qa.createReply({
      answerId: answer.id,
      authorId: asker.id,
      body: "Thanks!",
      createdAt: at,
    });
    expect((await data.qa.listReplies([answer.id])).map((r) => r.id)).toEqual([reply.id]);

    await data.qa.updateQuestion(question.id, { acceptedAnswerId: answer.id });
    expect((await data.qa.getQuestion(question.id))?.acceptedAnswerId).toBe(answer.id);

    await data.qa.updateQuestion(question.id, {
      kind: "faq",
      promotedAt: at,
      promotedById: helper.id,
      updatedAt: at,
    });
    expect(await data.qa.getQuestion(question.id)).toMatchObject({
      kind: "faq",
      promotedById: helper.id,
    });

    // Removed answers stay as placeholders; hidden ones disappear; neither is counted.
    await data.qa.updateAnswer(answer.id, { visibility: "removed" });
    expect((await data.qa.listAnswers([question.id])).map((a) => a.visibility)).toEqual([
      "removed",
    ]);
    expect(await data.qa.countVisibleAnswers([question.id])).toEqual(new Map());
    await data.qa.updateAnswer(answer.id, { visibility: "hidden" });
    expect(await data.qa.listAnswers([question.id])).toEqual([]);

    for (const targetType of ["question", "answer", "reply"] as const) {
      const targetId = { question: question.id, answer: answer.id, reply: reply.id }[targetType];
      await data.votes.setVote({ targetType, targetId, voterId: helper.id, on: true, at });
      await data.votes.setVote({ targetType, targetId, voterId: helper.id, on: true, at });
      expect((await data.votes.countVotes(targetType, [targetId])).get(targetId)).toBe(1);
    }
  });
});

describe("difficulty ratings", () => {
  it("keeps one editable rating per student, offering and professor", async () => {
    const rater = await student("ratings.rater");
    const at = new Date(NOW);
    const rate = (score: number) =>
      data.ratings.upsert({ offeringId: "100", instructorId: "1", raterId: rater.id, score, at });

    await Promise.all([rate(2), rate(2), rate(2)]);
    await rate(5);
    expect(await data.ratings.aggregate(["100", "101"])).toEqual([
      { offeringId: "100", instructorId: "1", sum: 5, count: 1 },
    ]);
    expect(await data.ratings.listByRater(rater.id, ["100"])).toMatchObject([{ score: 5 }]);
    await expect(rate(6)).rejects.toThrow(/difficulty_ratings_score_chk/);
  });
});

describe("services on MySQL", () => {
  const now = new Date(NOW);
  const config = (): AppConfig => ({
    env: "test",
    dataAdapter: "mysql",
    authProvider: "mock",
    mailer: "mock",
    fileStorage: "local",
    fileStorageDir: storageDir,
    allowedEmailDomains: ["student.ius.edu.ba"],
    appUrl: "http://localhost:3000",
    usesMockData: true,
    usesFictionalData: false,
    secureCookies: false,
  });
  const setup = () =>
    createServices(config(), {
      store: createMockStore(),
      clock: () => new Date(now.getTime()),
      mysql: { pool, catalogCacheTtlMs: 0 },
    });

  it("registers a student through the emailed link", async () => {
    const services = setup();
    const email = "flow.student@student.ius.edu.ba";
    const registered = await services.auth.register({
      displayName: "Flow Student",
      email,
      programId: "2",
      yearOfStudy: "3",
      acceptGuidelines: "on",
    });
    expect(registered.ok).toBe(true);
    if (!services.dev) throw new Error("dev tools expected");
    expect(await services.dev.listDemoAccounts()).toEqual([]);

    const mail = (await services.dev.listMailbox()).find((entry) => entry.to === email);
    const link = mail?.links.find((href) => href.includes("/verify?token=")) ?? "http://x";
    const token = new URL(link).searchParams.get("token") ?? "";
    const signedIn = await services.auth.completeSignIn(token);
    if (!signedIn.ok) throw new Error("sign-in failed");
    const viewer = await services.auth.getViewer(signedIn.value.session.token);
    expect(viewer).toMatchObject({ displayName: "Flow Student", programId: "2", yearOfStudy: 3 });
    expect(await scalar("SELECT COUNT(*) FROM students WHERE email = ?", [email])).toBe(1);
  });

  it("uploads, serves, votes on and removes a note with its file", async () => {
    const services = setup();
    const author = await student("flow.author");
    const voter = await student("flow.voter");
    const offeringId = await fallOffering("1");
    const bytes = createSamplePdf("Fictional notes", ["Week 5"]);
    const file: IncomingFile = {
      name: "week5.pdf",
      type: "application/pdf",
      size: bytes.length,
      read: async () => bytes,
    };

    const uploaded = await services.notes.upload(
      author,
      {
        offeringId,
        weekNumber: "5",
        title: "Week 5 notes",
        description: "",
        confirmRights: "on",
      },
      file,
    );
    if (!uploaded.ok) throw new Error(JSON.stringify(uploaded.error));
    const { noteId } = uploaded.value;
    expect(await readdir(path.join(storageDir, "notes"))).toHaveLength(1);

    const served = await services.notes.getFile(voter, noteId);
    expect(Array.from(served?.bytes ?? [])).toEqual(Array.from(bytes));
    expect((await services.notes.setVote(author, noteId, true)).ok).toBe(false);
    const voted = await services.notes.setVote(voter, noteId, true);
    expect(voted.ok && voted.value.voteCount).toBe(1);

    const week = await services.notes.getWeekSubmissions(voter, offeringId, 5, "top");
    expect(week?.notes.map((note) => [note.title, note.voteCount, note.authorName])).toEqual([
      ["Week 5 notes", 1, "Test flow.author"],
    ]);

    expect((await services.notes.remove(author, noteId)).ok).toBe(true);
    expect(await services.notes.getFile(voter, noteId)).toBeNull();
    expect(await readdir(path.join(storageDir, "notes"))).toEqual([]);
  });

  it("rates a semester with a professor and hides small groups", async () => {
    const services = setup();
    const rater = await student("flow.rater");
    expect((await services.ratings.rate(rater, "101", { instructorId: "2", score: "4" })).ok).toBe(
      true,
    );
    const view = await services.ratings.getDifficulty(rater, "1");
    const row = view?.rows.find((item) => item.offeringId === "101");
    expect(row).toMatchObject({ yourScore: 4, summary: { status: "insufficient" } });
    // Fall 2026/27 has no professor yet, so nothing can be rated there.
    const fall = await fallOffering("1");
    expect(view?.rows.some((item) => item.offeringId === fall)).toBe(false);
  });

  it("asks, answers and accepts in course Q&A", async () => {
    const services = setup();
    const asker = await student("flow.asker");
    const helper = await student("flow.helper");
    const asked = await services.qa.askQuestion(asker, "2", {
      title: "Which chapters matter most?",
      body: "",
      offeringId: await fallOffering("2"),
    });
    if (!asked.ok) throw new Error(JSON.stringify(asked.error));
    const answered = await services.qa.answer(helper, asked.value.questionId, {
      body: "Chapters 3 and 4, mostly.",
      offeringId: "",
    });
    if (!answered.ok) throw new Error(JSON.stringify(answered.error));
    expect(
      (await services.qa.setAcceptedAnswer(asker, asked.value.questionId, answered.value.answerId))
        .ok,
    ).toBe(true);
    const thread = await services.qa.getThread(asker, asked.value.questionId);
    expect(thread?.answers.map((answer) => answer.body)).toEqual(["Chapters 3 and 4, mostly."]);
  });
});

describe("contributions", () => {
  // A year no other test writes to, so the totals are exactly what this test creates.
  const at = new Date("2030-03-10T12:00:00.000Z");
  const range = { from: new Date("2030-01-01T00:00:00Z"), to: new Date("2031-01-01T00:00:00Z") };

  it("counts visible notes, Q&A, upvotes and accepted answers per student", async () => {
    const sharer = await student("contrib.sharer");
    const helper = await student("contrib.helper");
    const asker = await student("contrib.asker");
    const offeringId = await fallOffering("1");
    const file = {
      storageKey: "notes/contrib.pdf",
      fileName: "contrib.pdf",
      contentType: "application/pdf" as const,
      sizeBytes: 10,
    };
    const note = await data.notes.create({
      courseId: "1",
      offeringId,
      weekId: `${offeringId}-2`,
      authorId: sharer.id,
      title: "Shared",
      description: null,
      file,
      createdAt: at,
    });
    const removed = await data.notes.create({
      courseId: "1",
      offeringId,
      weekId: `${offeringId}-2`,
      authorId: sharer.id,
      title: "Removed",
      description: null,
      file,
      createdAt: at,
    });
    await data.notes.setVisibility(removed.id, "removed", at);
    for (const voter of [helper, asker]) {
      await data.votes.setVote({
        targetType: "note",
        targetId: note.id,
        voterId: voter.id,
        on: true,
        at,
      });
    }
    await data.votes.setVote({
      targetType: "note",
      targetId: removed.id,
      voterId: helper.id,
      on: true,
      at,
    });

    const question = await data.qa.createQuestion({
      courseId: "1",
      offeringId,
      kind: "discussion",
      authorId: asker.id,
      title: "Where are the lab slides?",
      body: null,
      createdAt: at,
    });
    const answer = await data.qa.createAnswer({
      questionId: question.id,
      authorId: helper.id,
      body: "On the course page.",
      offeringId: null,
      createdAt: at,
    });
    await data.qa.updateQuestion(question.id, { acceptedAnswerId: answer.id });
    await data.qa.createReply({
      answerId: answer.id,
      authorId: asker.id,
      body: "Thanks!",
      createdAt: at,
    });
    await data.votes.setVote({
      targetType: "answer",
      targetId: answer.id,
      voterId: sharer.id,
      on: true,
      at,
    });

    const byUser = new Map((await data.contributions.listTotals(range)).map((t) => [t.userId, t]));
    expect([...byUser.keys()].sort()).toEqual([sharer.id, helper.id, asker.id].sort());
    expect(byUser.get(sharer.id)).toMatchObject({ notes: 1, upvotesReceived: 2 });
    expect(byUser.get(helper.id)).toMatchObject({
      answers: 1,
      acceptedAnswers: 1,
      upvotesReceived: 1,
    });
    expect(byUser.get(asker.id)).toMatchObject({ questions: 1, replies: 1, notes: 0 });
    expect(byUser.get(asker.id)?.lastContributionAt.toISOString()).toBe(at.toISOString());

    // Without a range, everything counts, including earlier tests' content.
    const allTime = await data.contributions.listTotals();
    expect(allTime.find((t) => t.userId === sharer.id)).toMatchObject({ notes: 1 });
    expect(allTime.length).toBeGreaterThan(3);
  });
});

describe("profiles, following and moderation (0003)", () => {
  const at = new Date("2026-12-20T09:00:00.000Z");

  it("keeps a random public ID per student and edits profiles, roles and names", async () => {
    const one = await student("m4.one");
    const two = await student("m4.two");
    expect(one.publicId).toMatch(/^[a-f0-9]{16}$/);
    expect(one.publicId).not.toBe(two.publicId);
    expect((await data.accounts.findByPublicId(one.publicId))?.id).toBe(one.id);
    expect(await data.accounts.findByPublicId("0000000000000000")).toBeNull();
    expect(await data.accounts.findByPublicId("not-an-id")).toBeNull();

    const found = await data.accounts.search("m4.one", 10);
    expect(found.map((account) => account.id)).toEqual([one.id]);
    expect(await data.accounts.search("%", 10)).toEqual([]);

    expect(
      await data.accounts.updateProfile(one.id, { programId: "2", yearOfStudy: null }),
    ).toMatchObject({
      programId: "2",
      yearOfStudy: null,
    });
    expect((await data.accounts.setRole(one.id, "moderator"))?.role).toBe("moderator");
    expect((await data.accounts.setStatus(one.id, "suspended"))?.status).toBe("suspended");
    expect((await data.accounts.setDisplayName(one.id, "Renamed Student"))?.displayName).toBe(
      "Renamed Student",
    );
  });

  it("follows and unfollows courses idempotently", async () => {
    const follower = await student("m4.follower");
    for (const on of [true, true]) {
      await data.follows.setFollow({ userId: follower.id, courseId: "1", on, at });
    }
    await data.follows.setFollow({ userId: follower.id, courseId: "2", on: true, at });
    expect((await data.follows.listFollowedCourseIds(follower.id)).sort()).toEqual(["1", "2"]);
    await data.follows.setFollow({ userId: follower.id, courseId: "1", on: false, at });
    await data.follows.setFollow({ userId: follower.id, courseId: "1", on: false, at });
    expect(await data.follows.listFollowedCourseIds(follower.id)).toEqual(["2"]);
    await expect(
      data.follows.setFollow({ userId: follower.id, courseId: "abc", on: true, at }),
    ).rejects.toThrow();
    expect(await data.follows.listFollowedCourseIds(follower.id)).toEqual(["2"]);
  });

  it("derives course and personal activity, and remembers when Home was seen", async () => {
    const asker = await student("m4.asker");
    const helper = await student("m4.helper");
    const question = await data.qa.createQuestion({
      courseId: "2",
      offeringId: null,
      kind: "discussion",
      authorId: asker.id,
      title: "Activity question",
      body: null,
      createdAt: new Date("2031-01-01T10:00:00Z"),
    });
    const answer = await data.qa.createAnswer({
      questionId: question.id,
      authorId: helper.id,
      body: "Activity answer",
      offeringId: null,
      createdAt: new Date("2031-01-01T11:00:00Z"),
    });
    await data.qa.updateQuestion(question.id, {
      acceptedAnswerId: answer.id,
      acceptedAt: new Date("2031-01-01T12:00:00Z"),
    });
    await data.qa.createReply({
      answerId: answer.id,
      authorId: asker.id,
      body: "Thank you!",
      createdAt: new Date("2031-01-01T13:00:00Z"),
    });

    const forAsker = await data.activity.listCourseActivity(["2"], {
      limit: 5,
      excludeAuthorId: asker.id,
    });
    expect(forAsker[0]).toMatchObject({ kind: "answer", id: answer.id, questionId: question.id });
    expect(forAsker.some((item) => item.kind === "question" && item.id === question.id)).toBe(
      false,
    );

    expect(
      (await data.activity.listPersonalActivity(asker.id, { limit: 5 })).map((item) => item.kind),
    ).toEqual(["answer_to_question"]);
    expect(
      (await data.activity.listPersonalActivity(helper.id, { limit: 5 })).map((item) => item.kind),
    ).toEqual(["reply_to_answer", "answer_accepted"]);

    expect(await data.activity.getSeenAt(asker.id)).toBeNull();
    await data.activity.setSeenAt(asker.id, at);
    expect((await data.activity.getSeenAt(asker.id))?.toISOString()).toBe(at.toISOString());
  });

  it("allows one open report per student and item, and closes them", async () => {
    const author = await student("m4.author");
    const reporter = await student("m4.reporter");
    const moderator = await student("m4.moderator");
    const question = await data.qa.createQuestion({
      courseId: "1",
      offeringId: null,
      kind: "discussion",
      authorId: author.id,
      title: "Reported question",
      body: null,
      createdAt: at,
    });
    const input = {
      targetType: "question" as const,
      targetId: question.id,
      reporterId: reporter.id,
      reason: "inappropriate" as const,
      details: "Rude.",
      createdAt: at,
    };
    const first = await data.reports.create(input);
    expect(first).toMatchObject({ status: "open", reason: "inappropriate", details: "Rude." });
    expect(await data.reports.create(input)).toBeNull();
    expect(
      await data.reports.listReportedTargets(reporter.id, "question", [question.id, "999999"]),
    ).toEqual(new Set([question.id]));
    const openBefore = await data.reports.countOpen();
    expect((await data.reports.listOpen(100)).map((report) => report.id)).toContain(first!.id);

    expect(
      await data.reports.closeForTarget("question", question.id, {
        status: "resolved",
        byId: moderator.id,
        at,
      }),
    ).toBe(1);
    expect(await data.reports.countOpen()).toBe(openBefore - 1);
    expect(
      (await data.reports.listClosed(100)).find((report) => report.id === first!.id),
    ).toMatchObject({
      status: "resolved",
      resolvedById: moderator.id,
    });
    // Once closed, the same student can report the item again.
    expect(await data.reports.create(input)).not.toBeNull();

    await data.qa.updateQuestion(question.id, { visibility: "hidden" });
    expect(
      (await data.reports.listHiddenContent(100)).some(
        (ref) => ref.targetType === "question" && ref.targetId === question.id,
      ),
    ).toBe(true);

    await data.qa.updateQuestion(question.id, { lockedAt: at, lockedById: moderator.id });
    expect(await data.qa.getQuestion(question.id)).toMatchObject({
      lockedById: moderator.id,
      visibility: "hidden",
    });
  });

  it("appends to the audit log and finds the latest entry per item", async () => {
    const actor = await student("m4.auditor");
    const before = await data.audit.count();
    for (const [index, reason] of ["First hide", "Second hide"].entries()) {
      await data.audit.record({
        actorId: actor.id,
        action: "content.hide",
        targetType: "note",
        targetId: "424242",
        reason,
        details: { reports: index },
        createdAt: new Date(at.getTime() + index * 1000),
      });
    }
    await data.audit.record({
      actorId: null,
      action: "account.role",
      targetType: "account",
      targetId: actor.id,
      reason: "Server command",
      details: null,
      createdAt: new Date(at.getTime() + 5000),
    });
    expect(await data.audit.count()).toBe(before + 3);
    const latest = await data.audit.latestFor("note", ["424242"], "content.hide");
    expect(latest.get("424242")).toMatchObject({ reason: "Second hide", details: { reports: 1 } });
    const [newest] = await data.audit.list({ limit: 1, offset: 0 });
    expect(newest).toMatchObject({ actorId: null, action: "account.role" });
  });

  it("searches visible content by every word, with accents and wildcards treated literally", async () => {
    const author = await student("m4.searcher");
    const question = await data.qa.createQuestion({
      courseId: "1",
      offeringId: null,
      kind: "discussion",
      authorId: author.id,
      title: "Rekurzija u Pythonu, 100% jasno?",
      body: "Primjeri osim faktorijela",
      createdAt: at,
    });
    expect(
      (await data.search.searchQuestions(["rekurzija", "faktorijela"], 10)).map((q) => q.id),
    ).toContain(question.id);
    expect((await data.search.searchQuestions(["100%"], 10)).map((q) => q.id)).toContain(
      question.id,
    );
    expect((await data.search.searchQuestions(["10_%"], 10)).map((q) => q.id)).not.toContain(
      question.id,
    );
    await data.qa.updateQuestion(question.id, { visibility: "hidden" });
    expect((await data.search.searchQuestions(["rekurzija"], 10)).map((q) => q.id)).not.toContain(
      question.id,
    );
  });

  it("edits FENSpace's own catalog data: semesters, offerings and overviews", async () => {
    await data.catalog.updatePeriod("3", {
      startsOn: "2025-10-06",
      endsOn: "2026-01-30",
      weekCount: 12,
    });
    const period = (await data.catalog.listPeriods()).find((item) => item.id === "3");
    expect(period).toMatchObject({ startsOn: "2025-10-06", endsOn: "2026-01-30", weekCount: 12 });
    expect(await data.catalog.listWeeks("100")).toHaveLength(12);

    const offering = await data.catalog.createOffering({
      courseId: "2",
      periodId: "2",
      instructorId: "1",
    });
    expect(offering).toMatchObject({ courseId: "2", periodId: "2", instructorIds: ["1"] });
    expect((await data.catalog.setOfferingInstructor(offering.id, null))?.instructorIds).toEqual(
      [],
    );
    expect((await data.catalog.listAllInstructors()).map((item) => item.id)).toEqual(
      expect.arrayContaining(["1", "2"]),
    );

    const sections = [
      {
        kind: "attendance" as const,
        text: "70% required.",
        source: "official" as const,
        sourceNote: "Syllabus",
      },
    ];
    await data.catalog.saveCourseOverview(offering.id, sections, at);
    await data.catalog.saveCourseOverview(offering.id, sections, new Date(at.getTime() + 1000));
    expect(await data.catalog.getCourseOverview(offering.id)).toMatchObject({ sections });
  });

  it("grants a role with the server command and records it without an actor", async () => {
    const target = await student("m4.granted");
    expect(
      await grantRole(admin, { email: target.email, role: "admin", reason: "First administrator" }),
    ).toMatchObject({ from: "student", to: "admin", changed: true });
    expect((await data.accounts.findById(target.id))?.role).toBe("admin");
    expect(
      await grantRole(admin, { email: target.email.toUpperCase(), role: "admin", reason: "Again" }),
    ).toMatchObject({ changed: false });
    const [entry] = await data.audit.list({ limit: 1, offset: 0 });
    expect(entry).toMatchObject({
      actorId: null,
      action: "account.role",
      targetId: target.id,
      reason: "First administrator",
      details: { from: "student", to: "admin", via: "server command" },
    });
    await expect(
      grantRole(admin, { email: "nobody@student.ius.edu.ba", role: "admin", reason: "x" }),
    ).rejects.toThrow(/No account/);
    await expect(
      grantRole(admin, { email: target.email, role: "owner", reason: "x" }),
    ).rejects.toThrow();
  });
});
