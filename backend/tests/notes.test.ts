import fs from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  createClient,
  samplePdf,
  signedInClient,
  signInAs,
  startTestServer,
  TEST_DOMAIN,
  TEST_NOW,
  type TestServer,
} from "./helpers.ts";

let server: TestServer;

beforeAll(async () => {
  server = await startTestServer();
});

afterAll(async () => {
  await server.close();
});

type Client = ReturnType<typeof createClient>;

/** Uploads a PDF and shares it as a note in week `week` of CSX101's current semester. */
async function shareNote(client: Client, title: string, week = 3, offeringId = 1) {
  const upload = await client.upload("/api/uploads?name=notes.pdf", samplePdf(title));
  expect(upload.status).toBe(201);
  const created = await client.post("/api/notes", {
    offeringId: offeringId,
    weekNumber: week,
    title: title,
    description: "",
    confirmRights: true,
    uploadId: upload.body.upload.id,
  });
  expect(created.status).toBe(201);
  return created.body.noteId as number;
}

function storedFilePath(noteId: number): string {
  const row = server.db.prepare("SELECT file_path FROM notes WHERE note_id = ?").get(noteId) as {
    file_path: string;
  };
  return path.join(server.config.uploadsDir, row.file_path);
}

describe("courses", () => {
  it("are only for signed-in students", async () => {
    const visitor = createClient(server.baseUrl);
    expect((await visitor.get("/api/courses")).status).toBe(401);
    expect((await visitor.get("/api/courses/1/notes")).status).toBe(401);
  });

  it("are listed by code, with their latest semester, note count and programs", async () => {
    const { client } = await signedInClient(server);
    const res = await client.get("/api/courses");
    expect(res.status).toBe(200);
    expect(res.body.courses.map((course: { code: string }) => course.code)).toEqual([
      "BUX101",
      "CSX101",
      "CSX210",
      "CSX499",
      "EEX201",
      "MTX101",
    ]);
    expect(res.body.courses[1]).toMatchObject({
      id: 1,
      title: "Introduction to Programming",
      programIds: [2, 7],
      latestSemester: "Fall 2026/27",
    });
    expect(res.body.courses[3].latestSemester).toBeNull();
    expect(res.body.programs.map((group: { facultyName: string }) => group.facultyName)).toContain(
      "Faculty of Engineering and Natural Sciences",
    );
  });

  it("open on the semester running today, with every semester to switch to", async () => {
    const { client } = await signedInClient(server);
    const res = await client.get("/api/courses/1");
    expect(res.status).toBe(200);
    expect(res.body.course).toEqual({
      id: 1,
      code: "CSX101",
      title: "Introduction to Programming",
      following: false,
    });
    expect(res.body.offerings).toEqual([
      {
        id: 1,
        label: "Fall 2026/27",
        status: "current",
        instructorNames: ["Ana Example"],
        weekCount: 15,
      },
      {
        id: 2,
        label: "Spring 2025/26",
        status: "past",
        instructorNames: ["Mirza Sample"],
        weekCount: 14,
      },
    ]);
    expect(res.body.selected.id).toBe(1);
    expect((await client.get("/api/courses/1?offering=2")).body.selected.status).toBe("past");
  });

  it("answer 404 for unknown courses, weeks and semesters of other courses", async () => {
    const { client } = await signedInClient(server);
    expect((await client.get("/api/courses/999")).status).toBe(404);
    expect((await client.get("/api/courses/abc/notes")).status).toBe(404);
    expect((await client.get("/api/courses/1?offering=3")).body.error).toBe(
      "This semester isn't listed for this course.",
    );
    expect((await client.get("/api/courses/1/notes?offering=x")).status).toBe(404);
    expect((await client.get("/api/courses/1/notes/weeks/16")).status).toBe(404);
    expect((await client.get("/api/courses/1/notes/weeks/0")).status).toBe(404);
    expect((await client.get("/api/courses/1/notes/weeks/14?offering=2")).status).toBe(200);
    expect((await client.get("/api/courses/1/notes/weeks/15?offering=2")).status).toBe(404);
  });

  it("show one card per teaching week, and none for a course without semesters", async () => {
    const { client } = await signedInClient(server);
    const res = await client.get("/api/courses/4/notes");
    expect(res.body.weeks).toHaveLength(15);
    expect(res.body.weeks[0]).toEqual({ weekNumber: 1, submissionCount: 0, topNote: null });
    const empty = await client.get("/api/courses/6/notes");
    expect(empty.status).toBe(200);
    expect(empty.body).toMatchObject({ offerings: [], selected: null, weeks: [] });
  });
});

describe("uploading notes", () => {
  it("needs an account and a request from FENSpace itself", async () => {
    const visitor = createClient(server.baseUrl);
    expect((await visitor.upload("/api/uploads", samplePdf())).status).toBe(401);
    const { client } = await signedInClient(server);
    const evil = createClient(server.baseUrl, "http://evil.example");
    expect((await evil.upload("/api/uploads", samplePdf())).status).toBe(403);
    expect(client.cookie()).not.toBeNull();
  });

  it("accepts only real PDFs up to 20 MB", async () => {
    const { client } = await signedInClient(server);
    const html = await client.upload("/api/uploads", Buffer.from("<html>"), "text/html");
    expect(html.status).toBe(415);
    expect(html.body.fields.file).toBe("Only PDF files can be uploaded for now.");
    const fake = await client.upload("/api/uploads", Buffer.from("<script>alert(1)</script>"));
    expect(fake.status).toBe(400);
    expect(fake.body.fields.file).toBe("This file doesn't look like a valid PDF.");
    expect((await client.upload("/api/uploads", Buffer.alloc(0))).body.fields.file).toBe(
      "The file is empty.",
    );
    const huge = Buffer.concat([samplePdf(), Buffer.alloc(20 * 1024 * 1024)]);
    const tooLarge = await client.upload("/api/uploads", huge);
    expect(tooLarge.status).toBe(413);
    expect(tooLarge.body.fields.file).toBe("The file is larger than 20 MB.");
  });

  it("stores the file under a random name and keeps a cleaned copy of the real one", async () => {
    const { client } = await signedInClient(server);
    const name = encodeURIComponent("../../Lecture 1: intro.PDF");
    const res = await client.upload(`/api/uploads?name=${name}`, samplePdf());
    expect(res.status).toBe(201);
    expect(res.body.upload).toMatchObject({ fileName: "Lecture 1 intro.pdf" });
    const row = server.db
      .prepare("SELECT file_path FROM pending_uploads WHERE upload_id = ?")
      .get(res.body.upload.id) as { file_path: string };
    expect(row.file_path).toMatch(/^notes\/[0-9a-f]{32}\.pdf$/);
    expect(fs.existsSync(path.join(server.config.uploadsDir, row.file_path))).toBe(true);
  });

  it("explains every problem with the form at once", async () => {
    const { client } = await signedInClient(server);
    const res = await client.post("/api/notes", { title: "x" });
    expect(res.status).toBe(400);
    expect(res.body.fields).toEqual({
      title: "Use at least 3 characters.",
      weekNumber: "Choose a week.",
      file: "Choose a PDF file to upload.",
      confirmRights: "Confirm that you're allowed to share this file.",
    });
  });

  it("refuses weeks the semester doesn't have and uploads of other students", async () => {
    const { client } = await signedInClient(server);
    const other = await signedInClient(server);
    const upload = await other.client.upload("/api/uploads", samplePdf());
    const res = await client.post("/api/notes", {
      offeringId: 1,
      weekNumber: 16,
      title: "Week 16 summary",
      confirmRights: true,
      uploadId: upload.body.upload.id,
    });
    expect(res.body.fields).toEqual({
      weekNumber: "Choose a week from the list.",
      file: "The uploaded file has expired. Please choose it again.",
    });
  });

  it("shares the note in its week, ranked and counted, and uses the upload only once", async () => {
    const { client } = await signedInClient(server);
    const upload = await client.upload("/api/uploads?name=week2.pdf", samplePdf());
    const form = {
      offeringId: "1",
      weekNumber: "2",
      title: "  Week 2   loops and arrays ",
      description: "Worked examples.\nWith answers to the lab.",
      confirmRights: true,
      uploadId: upload.body.upload.id,
    };
    const created = await client.post("/api/notes", form);
    expect(created.status).toBe(201);
    expect(created.body).toMatchObject({ courseId: 1, offeringId: 1, weekNumber: 2 });
    expect((await client.post("/api/notes", form)).body.fields.file).toMatch(/expired/);

    const week = await client.get("/api/courses/1/notes/weeks/2");
    const note = week.body.week.notes.find(
      (item: { id: number }) => item.id === created.body.noteId,
    );
    expect(note).toEqual({
      id: created.body.noteId,
      weekNumber: 2,
      title: "Week 2 loops and arrays",
      description: "Worked examples.\nWith answers to the lab.",
      authorName: "Lena Sample",
      authorProfileId: expect.stringMatching(/^[a-f0-9]{16}$/),
      createdAt: TEST_NOW.toISOString(),
      fileName: "week2.pdf",
      sizeBytes: samplePdf().length,
      voteCount: 0,
      viewerHasVoted: false,
      isOwn: true,
      canVote: false,
      canReport: false,
      reported: false,
      canHide: false,
    });
    const overview = await client.get("/api/courses/1/notes");
    expect(overview.body.weeks[1].submissionCount).toBeGreaterThanOrEqual(1);
    const directory = await client.get("/api/courses");
    expect(directory.body.courses[1].noteCount).toBeGreaterThanOrEqual(1);
  });

  it("allows 10 notes per student per hour", async () => {
    const { client } = await signedInClient(server);
    for (let i = 1; i <= 10; i++) {
      await shareNote(client, `Lab sheet ${i}`, 5, 3);
    }
    const upload = await client.upload("/api/uploads", samplePdf());
    const res = await client.post("/api/notes", {
      offeringId: 3,
      weekNumber: 5,
      title: "Lab sheet 11",
      confirmRights: true,
      uploadId: upload.body.upload.id,
    });
    expect(res.status).toBe(429);
    expect(res.body.error).toMatch(
      /^You've shared notes a lot recently\. Try again in \d+ minutes\.$/,
    );
  });
});

describe("votes", () => {
  it("count once per student, can be taken back, and never on your own notes", async () => {
    const author = await signedInClient(server);
    const noteId = await shareNote(author.client, "Week 4 recursion summary", 4);
    const voter = await signedInClient(server);

    expect((await voter.client.put(`/api/notes/${noteId}/vote`, { voted: true })).body).toEqual({
      voteCount: 1,
      voted: true,
    });
    expect((await voter.client.put(`/api/notes/${noteId}/vote`, { voted: true })).body).toEqual({
      voteCount: 1,
      voted: true,
    });
    expect((await voter.client.put(`/api/notes/${noteId}/vote`, { voted: false })).body).toEqual({
      voteCount: 0,
      voted: false,
    });
    const own = await author.client.put(`/api/notes/${noteId}/vote`, { voted: true });
    expect(own.status).toBe(403);
    expect(own.body.error).toBe("You can't vote for your own notes.");
    expect((await voter.client.put(`/api/notes/${noteId}/vote`, { voted: "yes" })).status).toBe(
      400,
    );
    expect((await voter.client.put("/api/notes/999999/vote", { voted: true })).status).toBe(404);
  });

  it("rank a week's notes: most votes first, then the newest", async () => {
    let now = TEST_NOW;
    const ranked = await startTestServer(() => now);
    try {
      const author = await signedInClient(ranked);
      const older = await shareNote(author.client, "Older summary", 6);
      now = new Date(TEST_NOW.getTime() + 60 * 1000);
      const newer = await shareNote(author.client, "Newer summary", 6);
      const voter = await signedInClient(ranked);

      let week = await voter.client.get("/api/courses/1/notes/weeks/6");
      expect(week.body.week.notes.map((note: { id: number }) => note.id)).toEqual([newer, older]);

      await voter.client.put(`/api/notes/${older}/vote`, { voted: true });
      week = await voter.client.get("/api/courses/1/notes/weeks/6");
      expect(week.body.week.notes.map((note: { id: number }) => note.id)).toEqual([older, newer]);
      expect(week.body.week.notes[0]).toMatchObject({ voteCount: 1, viewerHasVoted: true });
      const overview = await voter.client.get("/api/courses/1/notes");
      expect(overview.body.weeks[5]).toMatchObject({ submissionCount: 2, topNote: { id: older } });
    } finally {
      await ranked.close();
    }
  });
});

describe("the author's own notes", () => {
  it("can be edited by the author only", async () => {
    const author = await signedInClient(server);
    const noteId = await shareNote(author.client, "Week 7 summary", 7);
    const edited = await author.client.patch(`/api/notes/${noteId}`, {
      title: "Week 7 summary (fixed)",
      description: "Now with diagrams.",
    });
    expect(edited.status).toBe(200);
    expect(edited.body.note).toMatchObject({
      title: "Week 7 summary (fixed)",
      description: "Now with diagrams.",
    });
    expect((await author.client.patch(`/api/notes/${noteId}`, { title: "" })).body.fields).toEqual({
      title: "Give your notes a title.",
    });
    const other = await signedInClient(server);
    const res = await other.client.patch(`/api/notes/${noteId}`, { title: "Mine now" });
    expect(res.status).toBe(403);
  });

  it("can be removed by the author: the file is deleted and the note disappears", async () => {
    const author = await signedInClient(server);
    const noteId = await shareNote(author.client, "Week 8 summary", 8);
    const file = storedFilePath(noteId);
    expect(fs.existsSync(file)).toBe(true);

    const other = await signedInClient(server);
    expect((await other.client.delete(`/api/notes/${noteId}`)).status).toBe(403);
    expect((await author.client.delete(`/api/notes/${noteId}`)).body).toEqual({
      status: "removed",
    });
    expect(fs.existsSync(file)).toBe(false);

    const week = await other.client.get("/api/courses/1/notes/weeks/8");
    expect(week.body.week.notes.map((note: { id: number }) => note.id)).not.toContain(noteId);
    expect((await other.client.download(`/api/notes/${noteId}/file`)).status).toBe(404);
    expect((await other.client.put(`/api/notes/${noteId}/vote`, { voted: true })).status).toBe(404);
    expect((await author.client.delete(`/api/notes/${noteId}`)).status).toBe(404);
    expect((await author.client.patch(`/api/notes/${noteId}`, { title: "Back" })).status).toBe(404);
  });
});

describe("note files", () => {
  it("open in the browser or download, for signed-in students only", async () => {
    const author = await signedInClient(server);
    const noteId = await shareNote(author.client, "Week 9 summary", 9);
    const reader = await signedInClient(server);

    const preview = await reader.client.download(`/api/notes/${noteId}/file`);
    expect(preview.status).toBe(200);
    expect(preview.headers.get("content-type")).toBe("application/pdf");
    expect(preview.headers.get("content-disposition")).toBe(
      "inline; filename=\"notes.pdf\"; filename*=UTF-8''notes.pdf",
    );
    expect(preview.headers.get("cache-control")).toBe("private, no-store");
    expect(preview.headers.get("x-content-type-options")).toBe("nosniff");
    expect(preview.bytes.equals(samplePdf("Week 9 summary"))).toBe(true);

    const saved = await reader.client.download(`/api/notes/${noteId}/file?download=1`);
    expect(saved.headers.get("content-disposition")).toMatch(/^attachment; /);
    expect((await createClient(server.baseUrl).download(`/api/notes/${noteId}/file`)).status).toBe(
      401,
    );
  });

  it("of hidden notes are only for moderators", async () => {
    const author = await signedInClient(server);
    const noteId = await shareNote(author.client, "Week 10 summary", 10);
    server.db.prepare("UPDATE notes SET visibility = 'hidden' WHERE note_id = ?").run(noteId);

    expect((await author.client.download(`/api/notes/${noteId}/file`)).status).toBe(404);
    const moderator = await signInAs(server, `demo.moderator@${TEST_DOMAIN}`);
    expect((await moderator.download(`/api/notes/${noteId}/file`)).status).toBe(200);
    const week = await author.client.get("/api/courses/1/notes/weeks/10");
    expect(week.body.week.notes.map((note: { id: number }) => note.id)).not.toContain(noteId);
  });
});

describe("unused uploads", () => {
  it("expire after an hour, and their files are deleted", async () => {
    let now = TEST_NOW;
    const timed = await startTestServer(() => now);
    try {
      const { client } = await signedInClient(timed);
      const first = await client.upload("/api/uploads", samplePdf());
      const row = timed.db
        .prepare("SELECT file_path FROM pending_uploads WHERE upload_id = ?")
        .get(first.body.upload.id) as { file_path: string };
      const file = path.join(timed.config.uploadsDir, row.file_path);

      now = new Date(TEST_NOW.getTime() + 61 * 60 * 1000);
      const late = await client.post("/api/notes", {
        offeringId: 1,
        weekNumber: 1,
        title: "Late notes",
        confirmRights: true,
        uploadId: first.body.upload.id,
      });
      expect(late.body.fields).toEqual({
        file: "The uploaded file has expired. Please choose it again.",
      });

      await client.upload("/api/uploads", samplePdf());
      expect(fs.existsSync(file)).toBe(false);
      expect(
        timed.db
          .prepare("SELECT upload_id FROM pending_uploads WHERE upload_id = ?")
          .get(first.body.upload.id),
      ).toBeUndefined();
    } finally {
      await timed.close();
    }
  });
});
