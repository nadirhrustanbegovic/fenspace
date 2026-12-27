import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { checkActionReason, checkReport } from "../src/moderation.ts";
import {
  createClient,
  shareNoteAs,
  signedInStudent,
  signInAs,
  startTestServer,
  TEST_DOMAIN,
  TEST_NOW,
  type TestServer,
} from "./helpers.ts";

let server: TestServer;
let moderator: Client;
let ticks = 0;

// The clock moves on one second per reading, so later actions really are later. The moderator
// signs in once: sign-in links are limited to 5 per 15 minutes per address.
beforeAll(async () => {
  server = await startTestServer(() => new Date(TEST_NOW.getTime() + ticks++ * 1000));
  moderator = await signInAs(server, MODERATOR);
});

afterAll(async () => {
  await server.close();
});

type Client = ReturnType<typeof createClient>;
const MODERATOR = `demo.moderator@${TEST_DOMAIN}`;

let counter = 0;
function unique(text: string): string {
  counter++;
  return `${text} ${counter}`;
}

async function ask(client: Client, title: string): Promise<number> {
  const res = await client.post("/api/courses/1/questions", {
    title: title,
    details: "Some details about it.",
    offeringId: null,
  });
  expect(res.status).toBe(201);
  return res.body.questionId as number;
}

async function answer(client: Client, questionId: number, body: string): Promise<number> {
  const res = await client.post(`/api/questions/${questionId}/answers`, {
    body: body,
    offeringId: null,
  });
  expect(res.status).toBe(201);
  return res.body.answerId as number;
}

async function reply(client: Client, answerId: number, body: string): Promise<number> {
  const res = await client.post(`/api/answers/${answerId}/replies`, { body: body });
  expect(res.status).toBe(201);
  return res.body.replyId as number;
}

function report(client: Client, targetType: string, targetId: number, reason = "inaccurate") {
  return client.post("/api/reports", {
    targetType: targetType,
    targetId: targetId,
    reason: reason,
    details: "",
  });
}

function auditRows(targetType: string, targetId: number) {
  return server.db
    .prepare(
      "SELECT actor_id, action, reason, details FROM audit_log WHERE target_type = ? AND target_id = ?",
    )
    .all(targetType, String(targetId)) as {
    actor_id: number | null;
    action: string;
    reason: string | null;
    details: string | null;
  }[];
}

describe("who may do what", () => {
  it("signed-out visitors get 401 and students 403 from the moderation routes", async () => {
    const visitor = createClient(server.baseUrl);
    expect((await report(visitor, "note", 1)).status).toBe(401);
    expect((await visitor.get("/api/moderation")).status).toBe(401);

    const { client: student } = await signedInStudent(server, "Plain Student");
    expect((await student.get("/api/moderation")).status).toBe(403);
    expect((await student.get("/api/admin/summary")).status).toBe(403);
    const paths = ["hide", "restore", "dismiss"];
    for (let i = 0; i < paths.length; i++) {
      const res = await student.post(`/api/moderation/note/1/${paths[i]}`, { reason: "Because" });
      expect(res.status).toBe(403);
    }
  });
});

describe("reporting", () => {
  it("checks the input, refuses your own posts and keeps one open report per student", async () => {
    const { client: author } = await signedInStudent(server, "Rhea Author");
    const { client: reporter } = await signedInStudent(server, "Omar Reporter");
    const questionId = await ask(author, unique("How strict is the lab attendance rule"));

    expect((await report(reporter, "poster", questionId)).status).toBe(400);
    expect((await report(reporter, "question", 999999)).status).toBe(404);
    const noReason = await report(reporter, "question", questionId, "boring");
    expect(noReason.status).toBe(400);
    expect(noReason.body.fields).toEqual({ reason: "Choose a reason." });
    const own = await report(author, "question", questionId);
    expect(own.status).toBe(400);
    expect(own.body.error).toBe("You can't report your own post.");

    expect((await report(reporter, "question", questionId)).body).toEqual({ status: "reported" });
    const again = await report(reporter, "question", questionId, "other");
    expect(again.status).toBe(200);
    expect(again.body).toEqual({ status: "already_reported" });

    // The page shows "Reported" instead of the button; the author sees nothing of it.
    const seen = (await reporter.get(`/api/questions/${questionId}`)).body.question;
    expect(seen).toMatchObject({ canReport: true, reported: true, canHide: false });
    const authorView = (await author.get(`/api/questions/${questionId}`)).body.question;
    expect(authorView).toMatchObject({ canReport: false, reported: false, canHide: false });
    const modView = (await moderator.get(`/api/questions/${questionId}`)).body.question;
    expect(modView).toMatchObject({ canReport: false, canHide: true });
  });

  it("limits reports to 10 an hour per student", async () => {
    const { client: author } = await signedInStudent(server, "Busy Author");
    const { client: reporter } = await signedInStudent(server, "Eager Reporter");
    const questionId = await ask(author, unique("Which chapters does the final exam cover"));
    const answers: number[] = [];
    for (let i = 0; i < 11; i++) {
      answers.push(await answer(author, questionId, `Answer number ${i} with enough words.`));
    }
    for (let i = 0; i < 10; i++) {
      expect((await report(reporter, "answer", answers[i])).status).toBe(201);
    }
    const blocked = await report(reporter, "answer", answers[10]);
    expect(blocked.status).toBe(429);
    expect(blocked.body.error).toMatch(/reported a lot recently/);
  });

  it("can't report posts that are hidden, removed or under a hidden question", async () => {
    const { client: author } = await signedInStudent(server, "Nina Gone");
    const { client: reporter } = await signedInStudent(server, "Pavle Late");
    const questionId = await ask(author, unique("Is the midterm open book this year"));
    const answerId = await answer(author, questionId, "I think it was closed book last time.");
    expect(
      (await moderator.post(`/api/moderation/question/${questionId}/hide`, { reason: "Spam" }))
        .status,
    ).toBe(200);
    expect((await report(reporter, "question", questionId)).status).toBe(404);
    expect((await report(reporter, "answer", answerId)).status).toBe(404);
  });
});

describe("the moderation queue", () => {
  it("groups open reports by post without naming the reporters", async () => {
    const { client: author } = await signedInStudent(server, "Queue Author");
    const first = await signedInStudent(server, "First Reporter");
    const second = await signedInStudent(server, "Second Reporter");
    const noteId = await shareNoteAs(author, unique("Week 3 recursion summary"), "Short notes.");
    await report(first.client, "note", noteId, "copyright");
    await first.client.post("/api/reports", {
      targetType: "note",
      targetId: noteId,
      reason: "copyright",
      details: "Copied from the textbook",
    });
    await second.client.post("/api/reports", {
      targetType: "note",
      targetId: noteId,
      reason: "inaccurate",
      details: "Wrong base case on page 2",
    });

    const queue = (await moderator.get("/api/moderation")).body;
    const item = queue.open.find((entry: { key: string }) => entry.key === `note:${noteId}`);
    expect(item.preview).toMatchObject({
      type: "note",
      typeLabel: "Note",
      authorName: "Queue Author",
      courseCode: "CSX101",
      visibility: "visible",
      fileUrl: `/api/notes/${noteId}/file`,
      location: { type: "note", courseId: 1, offeringId: 1, weekNumber: 3, noteId: noteId },
    });
    expect(item.reports.map((entry: { reasonLabel: string }) => entry.reasonLabel)).toEqual([
      "Copyrighted, or not allowed to be shared",
      "Inaccurate or misleading",
    ]);
    expect(item.reports[1].details).toBe("Wrong base case on page 2");
    expect(JSON.stringify(queue)).not.toContain("First Reporter");
    expect(JSON.stringify(queue)).not.toContain("Second Reporter");
    expect(queue.openReportCount).toBeGreaterThanOrEqual(2);
    const summary = (await moderator.get("/api/admin/summary")).body;
    expect(summary.openReportCount).toBe(queue.openReportCount);
    expect(summary.areas).toEqual({
      moderation: true,
      faq: true,
      users: false,
      catalog: false,
      audit: false,
    });
  });
});

describe("hiding, restoring and dismissing", () => {
  it("needs a reason, closes the reports and writes the audit log", async () => {
    const { client: author } = await signedInStudent(server, "Hidden Author");
    const { client: reporter } = await signedInStudent(server, "Careful Reporter");
    const title = unique("Old exam with answers from last year");
    const noteId = await shareNoteAs(author, title);
    await report(reporter, "note", noteId, "copyright");

    const noReason = await moderator.post(`/api/moderation/note/${noteId}/hide`, { reason: " " });
    expect(noReason.status).toBe(400);
    expect(noReason.body.fields).toEqual({ reason: "Give a short reason." });
    expect(
      (await moderator.post(`/api/moderation/note/${noteId}/hide`, { reason: "ok" })).body.fields,
    ).toEqual({ reason: "Use at least 3 characters." });
    expect(
      (await moderator.post("/api/moderation/note/999999/hide", { reason: "Gone" })).status,
    ).toBe(404);

    const reason = "Shares a full exam with its answers";
    const hidden = await moderator.post(`/api/moderation/note/${noteId}/hide`, { reason: reason });
    expect(hidden.body).toEqual({ status: "hidden", reportsClosed: 1 });
    expect(
      (await moderator.post(`/api/moderation/note/${noteId}/hide`, { reason: reason })).status,
    ).toBe(409);

    // Hidden for students, the file included; moderators can still open the file.
    const week = (await reporter.get("/api/courses/1/notes/weeks/3")).body.week;
    expect(week.notes.map((note: { id: number }) => note.id)).not.toContain(noteId);
    expect((await reporter.download(`/api/notes/${noteId}/file`)).status).toBe(404);
    expect((await moderator.download(`/api/notes/${noteId}/file`)).status).toBe(200);

    // The author sees the reason on their own profile, nobody else does.
    const own = (await author.get("/api/profile")).body;
    expect(own.hiddenPosts).toEqual([
      {
        key: `note:${noteId}`,
        type: "note",
        typeLabel: "Note",
        title: title,
        courseCode: "CSX101",
        hiddenAt: expect.any(String),
        reason: reason,
      },
    ]);
    expect(own.notes.map((note: { id: number }) => note.id)).not.toContain(noteId);

    const queue = (await moderator.get("/api/moderation")).body;
    expect(queue.open.map((item: { key: string }) => item.key)).not.toContain(`note:${noteId}`);
    const inHidden = queue.hidden.find((item: { key: string }) => item.key === `note:${noteId}`);
    expect(inHidden).toMatchObject({ reason: reason, hiddenByName: "Demo Moderator" });
    expect(inHidden.preview.location).toBeNull();
    const closed = queue.closed.find(
      (item: { preview: { id: number } | null }) =>
        item.preview !== null && item.preview.id === noteId,
    );
    expect(closed).toMatchObject({ status: "resolved", resolvedByName: "Demo Moderator" });

    // Restoring brings it back, unchanged ("edited" stays off).
    expect(
      (
        await moderator.post(`/api/moderation/note/${noteId}/restore`, {
          reason: "Allowed after all",
        })
      ).body,
    ).toEqual({ status: "restored" });
    expect(
      (await moderator.post(`/api/moderation/note/${noteId}/restore`, { reason: "Again" })).status,
    ).toBe(409);
    const back = (await reporter.get("/api/courses/1/notes/weeks/3")).body.week;
    expect(back.notes.map((note: { id: number }) => note.id)).toContain(noteId);
    expect((await author.get("/api/profile")).body.hiddenPosts).toEqual([]);

    const rows = auditRows("note", noteId);
    expect(rows.map((row) => [row.action, row.reason, row.details])).toEqual([
      ["content.hide", reason, JSON.stringify({ reports: 1 })],
      ["content.restore", "Allowed after all", null],
    ]);
  });

  it("dismissing closes the reports but keeps the post", async () => {
    const { client: author } = await signedInStudent(server, "Kept Author");
    const { client: reporter } = await signedInStudent(server, "Wrong Reporter");
    const questionId = await ask(author, unique("Do labs start in the first week"));
    expect(
      (await moderator.post(`/api/moderation/question/${questionId}/dismiss`, { reason: "Fine" }))
        .status,
    ).toBe(409);
    await report(reporter, "question", questionId, "other");
    const dismissed = await moderator.post(`/api/moderation/question/${questionId}/dismiss`, {
      reason: "Nothing wrong with it",
    });
    expect(dismissed.body).toEqual({ status: "dismissed", reportsClosed: 1 });
    expect((await reporter.get(`/api/questions/${questionId}`)).status).toBe(200);
    // The reporter can report it again later, as a new report.
    expect((await reporter.get(`/api/questions/${questionId}`)).body.question.reported).toBe(false);
    expect(auditRows("question", questionId).map((row) => row.action)).toEqual(["reports.dismiss"]);
  });

  it("a hidden answer disappears with its replies; a removed one stays as a placeholder", async () => {
    const { client: asker } = await signedInStudent(server, "Thread Asker");
    const { client: helper } = await signedInStudent(server, "Thread Helper");
    const questionId = await ask(asker, unique("How do I start the recursion homework"));
    const hiddenAnswer = await answer(helper, questionId, "Copy the solution from the forum.");
    const replyId = await reply(asker, hiddenAnswer, "Is that allowed?");
    const removedAnswer = await answer(helper, questionId, "Start with the base case first.");
    await reply(asker, removedAnswer, "Thanks, that helped");
    await helper.delete(`/api/answers/${removedAnswer}`);

    const hidden = await moderator.post(`/api/moderation/answer/${hiddenAnswer}/hide`, {
      reason: "Encourages copying solutions",
    });
    expect(hidden.status).toBe(200);
    const thread = (await asker.get(`/api/questions/${questionId}`)).body;
    expect(
      thread.answers.map((item: { id: number; removed: boolean }) => [item.id, item.removed]),
    ).toEqual([[removedAnswer, true]]);
    // The reply under the hidden answer can't be reported or reached either.
    const { client: other } = await signedInStudent(server, "Thread Other");
    expect((await report(other, "reply", replyId)).status).toBe(404);
    expect((await helper.get("/api/profile")).body.hiddenPosts[0]).toMatchObject({
      type: "answer",
      reason: "Encourages copying solutions",
    });
  });
});

describe("input checks", () => {
  it("trims reasons and report details", () => {
    expect(checkActionReason({ reason: "  Spam link  " })).toEqual({
      reason: "Spam link",
      errors: {},
    });
    expect(checkActionReason({ reason: "x".repeat(501) }).errors).toEqual({
      reason: "Use at most 500 characters.",
    });
    expect(checkReport({ reason: "sensitive", details: "  Phone number in it " })).toEqual({
      reason: "sensitive",
      details: "Phone number in it",
      errors: {},
    });
    expect(checkReport({ reason: "other", details: "y".repeat(501) }).errors).toEqual({
      details: "Use at most 500 characters.",
    });
  });
});
