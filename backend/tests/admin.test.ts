import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { grantRole } from "../src/admin.ts";
import { checkSemesterUpdate, parseOverviewForm } from "../src/catalog-admin.ts";
import {
  createClient,
  latestToken,
  shareNoteAs,
  signedInStudent,
  signInAs,
  startTestServer,
  TEST_DOMAIN,
  TEST_NOW,
  type TestServer,
} from "./helpers.ts";

let server: TestServer;
let admin: Client;
let moderator: Client;
let ticks = 0;

// The clock moves on one second per reading. Admin and moderator sign in once each: sign-in
// links are limited to 5 per 15 minutes per address.
beforeAll(async () => {
  server = await startTestServer(() => new Date(TEST_NOW.getTime() + ticks++ * 1000));
  admin = await signInAs(server, ADMIN);
  moderator = await signInAs(server, MODERATOR);
});

afterAll(async () => {
  await server.close();
});

type Client = ReturnType<typeof createClient>;
const ADMIN = `demo.admin@${TEST_DOMAIN}`;
const MODERATOR = `demo.moderator@${TEST_DOMAIN}`;

function profileIdOf(email: string): string {
  const row = server.db.prepare("SELECT public_id FROM students WHERE email = ?").get(email) as {
    public_id: string;
  };
  return row.public_id;
}

function accountRow(email: string) {
  return server.db
    .prepare("SELECT role, status, first_name, last_name FROM students WHERE email = ?")
    .get(email) as { role: string; status: string; first_name: string; last_name: string };
}

describe("who may do what", () => {
  it("only admins manage accounts, the catalog and the audit log", async () => {
    const visitor = createClient(server.baseUrl);
    expect((await visitor.get("/api/admin/accounts?q=demo")).status).toBe(401);
    const { client: student } = await signedInStudent(server, "Curious Student");
    const paths = [
      "/api/admin/accounts?q=demo",
      "/api/admin/audit",
      "/api/admin/catalog/semesters",
    ];
    for (let i = 0; i < paths.length; i++) {
      expect((await student.get(paths[i])).status).toBe(403);
      expect((await moderator.get(paths[i])).status).toBe(403);
      expect((await admin.get(paths[i])).status).toBe(200);
    }
    expect((await moderator.put("/api/admin/catalog/offerings/1", { professorId: 2 })).status).toBe(
      403,
    );
    const summary = (await admin.get("/api/admin/summary")).body;
    expect(summary.areas).toEqual({
      moderation: true,
      faq: true,
      users: true,
      catalog: true,
      audit: true,
    });
  });
});

describe("users and roles", () => {
  it("finds accounts by every word of the name or email, accents ignored", async () => {
    await signedInStudent(server, "Željka Đurić");
    const short = (await admin.get("/api/admin/accounts?q=z")).body;
    expect(short).toEqual({ query: "z", searched: false, accounts: [], more: false });
    const found = (await admin.get(`/api/admin/accounts?q=${encodeURIComponent("zeljka duric")}`))
      .body;
    expect(found.searched).toBe(true);
    expect(found.accounts).toHaveLength(1);
    expect(found.accounts[0]).toMatchObject({
      displayName: "Željka Đurić",
      role: "student",
      roleLabel: "Student",
      status: "active",
      isSelf: false,
      canManage: true,
    });
    const demo = (await admin.get("/api/admin/accounts?q=demo")).body.accounts;
    const self = demo.find((account: { email: string }) => account.email === ADMIN);
    expect(self).toMatchObject({ isSelf: true, canManage: false, roleLabel: "Administrator" });
  });

  it("changes roles with a reason, but never your own or an admin's", async () => {
    const { email, profileId } = await signedInStudent(server, "Future Moderator");
    const path = `/api/admin/accounts/${profileId}/role`;

    const bad = await admin.put(path, { role: "admin", reason: "" });
    expect(bad.status).toBe(400);
    expect(bad.body.fields).toEqual({
      role: "Choose student or moderator.",
      reason: "Give a short reason.",
    });
    const saved = await admin.put(path, { role: "moderator", reason: "Helps a lot in CSX101" });
    expect(saved.body).toMatchObject({
      status: "saved",
      account: { profileId: profileId, role: "moderator", roleLabel: "Moderator" },
    });
    expect(accountRow(email).role).toBe("moderator");
    expect((await admin.put(path, { role: "moderator", reason: "Again" })).body.status).toBe(
      "unchanged",
    );

    const own = await admin.put(`/api/admin/accounts/${profileIdOf(ADMIN)}/role`, {
      role: "student",
      reason: "Testing",
    });
    expect(own.status).toBe(403);
    expect(own.body.error).toBe("You can't change your own account.");
    expect(
      (
        await admin.put("/api/admin/accounts/0000000000000000/role", {
          role: "student",
          reason: "Gone",
        })
      ).status,
    ).toBe(404);

    // Make a second admin with the server command; the site can't change them.
    const { email: otherEmail, profileId: otherId } = await signedInStudent(server, "Other Admin");
    grantRole(server.db, otherEmail, "admin", "Second admin for the test", TEST_NOW);
    const other = await admin.put(`/api/admin/accounts/${otherId}/status`, {
      status: "suspended",
      reason: "Testing",
    });
    expect(other.status).toBe(403);
    expect(other.body.error).toBe("Admins are managed with the server command only.");
  });

  it("suspending signs the student out at once and stops new sign-ins", async () => {
    const { client, email, profileId } = await signedInStudent(server, "Suspended Student");
    expect((await client.get("/api/auth/me")).body.viewer).not.toBeNull();

    const res = await admin.put(`/api/admin/accounts/${profileId}/status`, {
      status: "suspended",
      reason: "Repeated spam after warnings",
    });
    expect(res.body.account.status).toBe("suspended");
    expect((await client.get("/api/home")).status).toBe(401);
    const sessions = server.db
      .prepare(
        "SELECT session_id FROM sessions WHERE student_id = (SELECT student_id FROM students WHERE email = ?)",
      )
      .all(email);
    expect(sessions).toEqual([]);

    // A new sign-in link isn't sent while suspended.
    const fresh = createClient(server.baseUrl);
    const before = server.db
      .prepare("SELECT message_id FROM dev_mailbox WHERE to_email = ?")
      .all(email);
    await fresh.post("/api/auth/login", { email: email });
    const after = server.db
      .prepare("SELECT message_id FROM dev_mailbox WHERE to_email = ?")
      .all(email);
    expect(after.length).toBe(before.length);

    await admin.put(`/api/admin/accounts/${profileId}/status`, {
      status: "active",
      reason: "Appeal accepted",
    });
    await fresh.post("/api/auth/login", { email: email });
    await fresh.post("/api/auth/verify", { token: latestToken(server.db, email) });
    expect((await fresh.get("/api/home")).status).toBe(200);
  });

  it("renames accounts, checking the name like on sign-up", async () => {
    const { email, profileId } = await signedInStudent(server, "Rude Name");
    const path = `/api/admin/accounts/${profileId}/name`;
    expect(
      (await admin.put(path, { displayName: "x", reason: "Name breaks the rules" })).body.fields,
    ).toHaveProperty("displayName");
    const res = await admin.put(path, {
      displayName: "Renamed Student",
      reason: "Name breaks the rules",
    });
    expect(res.body.account.displayName).toBe("Renamed Student");
    expect(accountRow(email)).toMatchObject({ first_name: "Renamed", last_name: "Student" });
  });
});

describe("the server command", () => {
  it("grants any role, records it without an actor and refuses unknown values", () => {
    expect(() => grantRole(server.db, "nobody@example.edu", "admin", "Test", TEST_NOW)).toThrow(
      /no account/,
    );
    expect(() => grantRole(server.db, MODERATOR, "owner", "Test", TEST_NOW)).toThrow(/role must/);
    const result = grantRole(
      server.db,
      ` ${MODERATOR.toUpperCase()} `,
      "moderator",
      "Test",
      TEST_NOW,
    );
    expect(result).toEqual({
      name: "Demo Moderator",
      from: "moderator",
      to: "moderator",
      changed: false,
    });
  });
});

describe("the audit log", () => {
  it("lists every action newest first, with readable targets and details", async () => {
    const { profileId } = await signedInStudent(server, "Audited Student");
    await admin.put(`/api/admin/accounts/${profileId}/role`, {
      role: "moderator",
      reason: "Trusted helper",
    });
    await admin.put("/api/admin/catalog/offerings/4", { professorId: 2 });

    const log = (await admin.get("/api/admin/audit")).body;
    expect(log.page).toBe(1);
    expect(log.entries[0]).toMatchObject({
      action: "offering.update",
      actionLabel: "Changed a course offering",
      actorName: "Demo Admin",
      targetLabel: expect.stringMatching(/^MTX101, (Fall|Spring) \d{4}\/\d{2}$/),
      reason: null,
      details: "from: no professor, to: Mirza Sample",
    });
    expect(log.entries[1]).toMatchObject({
      action: "account.role",
      actionLabel: "Changed a role",
      targetLabel: "Account: Audited Student",
      reason: "Trusted helper",
      details: "from: student, to: moderator",
    });
    const serverCommand = log.entries.find(
      (entry: { reason: string | null }) => entry.reason === "Second admin for the test",
    );
    expect(serverCommand.actorName).toBe("Server command");
    // Out-of-range pages show the last page.
    expect((await admin.get("/api/admin/audit?page=999")).body.page).toBe(log.pageCount);
  });
});

describe("the catalog", () => {
  it("edits a semester's dates and weeks; notes in dropped weeks disappear everywhere", async () => {
    const { client: student } = await signedInStudent(server, "Week Fourteen");
    const title = "Late semester review sheet";
    const noteId = await shareNoteAs(student, title, "", 14);
    expect((await student.get("/api/profile")).body.notes).toHaveLength(1);
    async function csx101NoteCount(): Promise<number> {
      const courses = (await student.get("/api/courses")).body.courses as {
        id: number;
        noteCount: number;
      }[];
      return courses.filter((entry) => entry.id === 1)[0].noteCount;
    }
    const countBefore = await csx101NoteCount();

    const semesters = (await admin.get("/api/admin/catalog/semesters")).body.semesters;
    const current = semesters.find((semester: { status: string }) => semester.status === "current");
    const path = `/api/admin/catalog/semesters/${current.id}`;
    const bad = await admin.put(path, {
      startsOn: "2027-02-30",
      endsOn: current.startsOn,
      weekCount: 0,
    });
    expect(bad.body.fields).toEqual({
      startsOn: "Enter the first day as a date.",
      weekCount: "Use 1 to 30 weeks.",
    });
    const ok = await admin.put(path, {
      startsOn: current.startsOn,
      endsOn: current.endsOn,
      weekCount: 12,
    });
    expect(ok.body).toEqual({ status: "saved" });

    expect((await student.get("/api/courses/1/notes/weeks/14")).status).toBe(404);
    expect((await student.get("/api/profile")).body.notes).toEqual([]);
    const search = (await student.get(`/api/search?q=${encodeURIComponent(title)}`)).body;
    expect(search.notes).toEqual([]);
    expect(await csx101NoteCount()).toBe(countBefore - 1);
    const home = (await student.get("/api/home")).body;
    expect(JSON.stringify(home)).not.toContain(title);

    // Back to 15 weeks: the note is there again, nothing was deleted.
    await admin.put(path, { startsOn: current.startsOn, endsOn: current.endsOn, weekCount: 15 });
    const week = (await student.get("/api/courses/1/notes/weeks/14")).body.week;
    expect(week.notes.map((note: { id: number }) => note.id)).toEqual([noteId]);
  });

  it("adds a semester offering and sets its professor", async () => {
    // CSX499 has no offerings in the demo.
    const view = (await admin.get("/api/admin/catalog/courses/6")).body;
    expect(view.course).toEqual({ id: 6, code: "CSX499", title: "Senior Project" });
    expect(view.offerings).toEqual([]);
    expect(view.availableSemesters).toHaveLength(2);
    expect(view.professors.map((professor: { name: string }) => professor.name)).toEqual([
      "Ana Example",
      "Mirza Sample",
    ]);

    const semesterId = view.availableSemesters[0].id;
    const bad = await admin.post("/api/admin/catalog/courses/6/offerings", {
      semesterId: 999,
      professorId: 42,
    });
    expect(bad.body.fields).toEqual({
      semesterId: "Choose a semester.",
      professorId: "Choose a professor from the list.",
    });
    const created = await admin.post("/api/admin/catalog/courses/6/offerings", {
      semesterId: semesterId,
      professorId: null,
    });
    expect(created.status).toBe(201);
    const twice = await admin.post("/api/admin/catalog/courses/6/offerings", {
      semesterId: semesterId,
      professorId: null,
    });
    expect(twice.body.fields).toEqual({
      semesterId: "This course already has an offering in that semester.",
    });

    const offeringId = created.body.offeringId;
    await admin.put(`/api/admin/catalog/offerings/${offeringId}`, { professorId: 1 });
    const { client: student } = await signedInStudent(server, "Senior Student");
    const course = (await student.get(`/api/courses/6?offering=${offeringId}`)).body;
    expect(course.selected).toMatchObject({ id: offeringId, instructorNames: ["Ana Example"] });
    expect((await admin.get("/api/admin/catalog/courses/6")).body.offerings).toEqual([
      expect.objectContaining({ id: offeringId, professorName: "Ana Example", hasOverview: false }),
    ]);
  });

  it("edits the overview students see, and removes it when emptied", async () => {
    const path = "/api/admin/catalog/offerings/3/overview";
    const empty = (await admin.get(path)).body;
    expect(empty).toMatchObject({ offeringId: 3, updatedAt: null });
    expect(empty.form.assessment).toEqual({ content: "", source: "official", sourceNote: "" });

    const form = {
      assessment: {
        content: "Final exam: 50\nMid-term exam - 30%\n\nHomework: 20",
        source: "official",
        sourceNote: "Course syllabus (fictional)",
      },
      attendance: { content: "", source: "official", sourceNote: "" },
      resources: {
        content: "Lecture slides\nPractice sets",
        source: "student",
        sourceNote: "Students",
      },
      advice: { content: "", source: "student", sourceNote: "" },
    };
    expect((await admin.put(path, form)).body).toEqual({ status: "saved", sectionCount: 2 });

    const { client: student } = await signedInStudent(server, "Overview Reader");
    const overview = (await student.get("/api/courses/2/overview?offering=3")).body.overview;
    expect(overview.sections).toEqual([
      {
        kind: "assessment",
        source: "official",
        sourceNote: "Course syllabus (fictional)",
        items: [
          { component: "Final exam", weightPercent: 50 },
          { component: "Mid-term exam", weightPercent: 30 },
          { component: "Homework", weightPercent: 20 },
        ],
      },
      {
        kind: "resources",
        source: "student",
        sourceNote: "Students",
        items: ["Lecture slides", "Practice sets"],
      },
    ]);
    const saved = (await admin.get(path)).body.form;
    expect(saved.assessment.content).toBe("Final exam: 50\nMid-term exam: 30\nHomework: 20");

    const cleared = await admin.put(path, {});
    expect(cleared.body).toEqual({ status: "saved", sectionCount: 0 });
    expect((await student.get("/api/courses/2/overview?offering=3")).body.overview).toBeNull();
    const rows = server.db
      .prepare("SELECT details FROM audit_log WHERE action = 'overview.update' AND target_id = '3'")
      .all() as { details: string }[];
    expect(rows.map((row) => JSON.parse(row.details).sections)).toEqual([
      "assessment, resources",
      "none",
    ]);
  });
});

describe("input checks", () => {
  it("semester dates must be real and in order, weeks a whole number", () => {
    expect(
      checkSemesterUpdate({ startsOn: "2027-02-01", endsOn: "2027-06-01", weekCount: "15" }),
    ).toEqual({
      values: { startsOn: "2027-02-01", endsOn: "2027-06-01", weekCount: 15 },
      errors: {},
    });
    expect(
      checkSemesterUpdate({ startsOn: "2027-06-01", endsOn: "2027-02-01", weekCount: 2.5 }).errors,
    ).toEqual({
      endsOn: "The semester must end after it starts.",
      weekCount: "Enter the number of teaching weeks as a whole number.",
    });
    expect(
      checkSemesterUpdate({ startsOn: "2028-02-29", endsOn: "2028-03-01", weekCount: 1 }).errors,
    ).toEqual({});
  });

  it("overview sections need a source note, readable weights and at most 100%", () => {
    const note = "Course syllabus (fictional)";
    expect(
      parseOverviewForm({ assessment: { content: "Exam: 60\nLabs: 50", sourceNote: note } }).errors,
    ).toEqual({
      "assessment.content": "The weights add up to 110%. They can't be more than 100%.",
    });
    expect(
      parseOverviewForm({ assessment: { content: "Exam sixty", sourceNote: note } }).errors,
    ).toEqual({
      "assessment.content": "Write one part per line, like “Midterm: 30”. Check “Exam sixty”.",
    });
    expect(
      parseOverviewForm({ advice: { content: "Start early", sourceNote: " " } }).errors,
    ).toEqual({
      "advice.sourceNote":
        "Say where this comes from, for example “Course syllabus, Fall 2026/27”.",
    });
    const long = parseOverviewForm({
      resources: { content: "x".repeat(301), source: "official", sourceNote: note },
    });
    expect(long.errors).toEqual({
      "resources.content": "Keep each resource under 300 characters.",
    });
  });
});
