import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { foldText } from "../src/text.ts";
import { cleanQuery, queryWords } from "../src/search.ts";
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
let ticks = 0;

// The clock moves on one second per reading, so newer posts really are newer.
beforeAll(async () => {
  server = await startTestServer(() => new Date(TEST_NOW.getTime() + ticks++ * 1000));
});

afterAll(async () => {
  await server.close();
});

type Client = ReturnType<typeof createClient>;

let counter = 0;
function unique(text: string): string {
  counter++;
  return `${text} ${counter}`;
}

/** Asks a discussion question; returns its ID. */
async function ask(client: Client, title: string, courseId = 1, details = ""): Promise<number> {
  const res = await client.post(`/api/courses/${courseId}/questions`, {
    title: title,
    details: details,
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

async function follow(client: Client, courseId: number, following = true) {
  const res = await client.put(`/api/courses/${courseId}/follow`, { following: following });
  expect(res.status).toBe(200);
}

describe("signed-out visitors", () => {
  it("get 401 from every community route", async () => {
    const visitor = createClient(server.baseUrl);
    const paths = ["/api/home", "/api/contributors", "/api/profile", "/api/search?q=intro"];
    for (let i = 0; i < paths.length; i++) {
      expect((await visitor.get(paths[i])).status).toBe(401);
    }
    expect((await visitor.get("/api/people/0123456789abcdef")).status).toBe(401);
    expect((await visitor.put("/api/courses/1/follow", { following: true })).status).toBe(401);
    expect((await visitor.put("/api/home/seen", { upTo: TEST_NOW.toISOString() })).status).toBe(
      401,
    );
    expect((await visitor.patch("/api/profile", { programId: 2 })).status).toBe(401);
  });
});

describe("following courses", () => {
  it("marks the course in the directory and on its pages, once", async () => {
    const { client } = await signedInStudent(server, "Amra Follower");
    await follow(client, 1);
    await follow(client, 1);
    const directory = await client.get("/api/courses");
    const entry = directory.body.courses.find((course: { id: number }) => course.id === 1);
    expect(entry.following).toBe(true);
    const other = directory.body.courses.find((course: { id: number }) => course.id === 2);
    expect(other.following).toBe(false);
    expect((await client.get("/api/courses/1")).body.course.following).toBe(true);
    expect((await client.get("/api/courses/1/faq")).body.course.following).toBe(true);
    const home = await client.get("/api/home");
    expect(home.body.courses.map((course: { code: string }) => course.code)).toEqual(["CSX101"]);

    await follow(client, 1, false);
    expect((await client.get("/api/courses/1")).body.course.following).toBe(false);
    expect((await client.get("/api/home")).body.courses).toEqual([]);
  });

  it("checks the course and the value", async () => {
    const { client } = await signedInStudent(server, "Amra Checker");
    expect((await client.put("/api/courses/999/follow", { following: true })).status).toBe(404);
    expect((await client.put("/api/courses/abc/follow", { following: true })).status).toBe(404);
    const wrong = await client.put("/api/courses/1/follow", { following: "yes" });
    expect(wrong.status).toBe(400);
    expect(wrong.body.fields.following).toBe(
      "Send true to follow the course or false to stop following it.",
    );
  });
});

describe("Home activity", () => {
  it("lists new notes, questions and answers by others in followed courses", async () => {
    const viewer = await signedInStudent(server, "Vedad Viewer");
    const classmate = await signedInStudent(server, "Selma Sharer");
    await follow(viewer.client, 1);

    const noteTitle = unique("Week 3 loops summary");
    const noteId = await shareNoteAs(classmate.client, noteTitle);
    const questionTitle = unique("When is the first lab quiz?");
    const questionId = await ask(classmate.client, questionTitle);
    const answerId = await answer(classmate.client, questionId, "Probably in week four.");
    await ask(classmate.client, unique("Is this in another course?"), 2);
    await ask(viewer.client, unique("My own question here"));

    const home = await viewer.client.get("/api/home");
    expect(home.status).toBe(200);
    // Newest first; after these come older posts, such as the demo answer to an FAQ entry.
    const recent = home.body.recent.slice(0, 3);
    expect(recent.map((item: { kind: string }) => item.kind)).toEqual([
      "answer",
      "question",
      "note",
    ]);
    expect(recent[2]).toEqual({
      key: `note:${noteId}`,
      kind: "note",
      actorName: "Selma Sharer",
      actorProfileId: classmate.profileId,
      subject: noteTitle,
      courseCode: "CSX101",
      at: expect.any(String),
      isNew: true,
      target: { type: "note", courseId: 1, offeringId: 1, weekNumber: 3, noteId: noteId },
    });
    expect(recent[1].target).toEqual({ type: "question", questionId: questionId, answerId: null });
    expect(recent[0]).toMatchObject({
      subject: questionTitle,
      target: { type: "question", questionId: questionId, answerId: answerId },
    });
    expect(home.body.forYou).toEqual([]);
  });

  it("tells students about answers, replies and accepted answers to their posts", async () => {
    const asker = await signedInStudent(server, "Lejla Asker");
    const helper = await signedInStudent(server, "Haris Helper");
    const title = unique("How do recursion exercises work?");
    const questionId = await ask(asker.client, title, 3);
    const answerId = await answer(helper.client, questionId, "Start with the base case first.");

    const theirTitle = unique("Where are the old exams?");
    const theirQuestion = await ask(helper.client, theirTitle, 3);
    const myAnswer = await answer(asker.client, theirQuestion, "In the library, ask at the desk.");
    expect(
      (await helper.client.put(`/api/questions/${theirQuestion}/accepted`, { answerId: myAnswer }))
        .status,
    ).toBe(200);
    expect(
      (await helper.client.post(`/api/answers/${myAnswer}/replies`, { body: "Found them!" }))
        .status,
    ).toBe(201);

    const home = await asker.client.get("/api/home");
    const forYou = home.body.forYou;
    expect(forYou.map((item: { kind: string }) => item.kind)).toEqual([
      "reply_to_answer",
      "answer_accepted",
      "answer_to_question",
    ]);
    expect(forYou[2]).toMatchObject({
      actorName: "Haris Helper",
      subject: title,
      courseCode: "MTX101",
      target: { type: "question", questionId: questionId, answerId: answerId },
    });
    expect(forYou[1]).toMatchObject({ actorName: "Haris Helper", subject: theirTitle });
    // Not following MTX101: other students' posts there aren't "recent activity".
    expect(home.body.recent).toEqual([]);
  });

  it("marks what arrived before the last visit as seen, never moving backwards", async () => {
    const viewer = await signedInStudent(server, "Nina Seen");
    const classmate = await signedInStudent(server, "Omar Poster");
    await follow(viewer.client, 4);
    await ask(classmate.client, unique("Circuit lab one partners?"), 4);

    const first = await viewer.client.get("/api/home");
    expect(first.body.recent[0].isNew).toBe(true);
    const seen = await viewer.client.put("/api/home/seen", { upTo: first.body.computedAt });
    expect(seen.status).toBe(200);
    const second = await viewer.client.get("/api/home");
    expect(second.body.recent[0].isNew).toBe(false);

    await ask(classmate.client, unique("Circuit lab two partners?"), 4);
    // An older time doesn't undo the newer mark; a time in the future counts as now.
    await viewer.client.put("/api/home/seen", { upTo: "2020-01-01T00:00:00.000Z" });
    const third = await viewer.client.get("/api/home");
    expect(third.body.recent.map((item: { isNew: boolean }) => item.isNew)).toEqual([true, false]);
    await viewer.client.put("/api/home/seen", { upTo: "2999-01-01T00:00:00.000Z" });
    await ask(classmate.client, unique("Circuit lab three partners?"), 4);
    const fourth = await viewer.client.get("/api/home");
    expect(fourth.body.recent[0].isNew).toBe(true);

    const wrong = await viewer.client.put("/api/home/seen", { upTo: "yesterday" });
    expect(wrong.status).toBe(400);
  });

  it("leaves out posts that were removed", async () => {
    const viewer = await signedInStudent(server, "Tarik Reader");
    const classmate = await signedInStudent(server, "Una Remover");
    await follow(viewer.client, 5);
    const questionId = await ask(classmate.client, unique("Management case study groups?"), 5);
    expect((await viewer.client.get("/api/home")).body.recent).toHaveLength(1);
    expect((await classmate.client.delete(`/api/questions/${questionId}`)).status).toBe(200);
    expect((await viewer.client.get("/api/home")).body.recent).toEqual([]);
  });
});

describe("profiles", () => {
  it("show public details and recent posts, never the email", async () => {
    const author = await signedInStudent(server, "Mirza Author");
    const viewer = await signedInStudent(server, "Dina Visitor");
    const noteTitle = unique("Pointers cheat sheet");
    await shareNoteAs(author.client, noteTitle);
    const questionTitle = unique("How strict is the attendance rule?");
    const questionId = await ask(author.client, questionTitle);
    await answer(author.client, questionId, "Asking for a friend who missed two labs.");

    const res = await viewer.client.get(`/api/people/${author.profileId}`);
    expect(res.status).toBe(200);
    expect(JSON.stringify(res.body)).not.toContain(author.email);
    expect(res.body).toMatchObject({
      profileId: author.profileId,
      displayName: "Mirza Author",
      programName: "Computer Engineering",
      yearOfStudy: 3,
      isViewer: false,
    });
    expect(res.body.notes.map((item: { title: string }) => item.title)).toEqual([noteTitle]);
    expect(res.body.questions[0]).toMatchObject({ title: questionTitle, courseCode: "CSX101" });
    expect(res.body.answers[0]).toMatchObject({
      title: questionTitle,
      excerpt: "Asking for a friend who missed two labs.",
    });
    expect(res.body.standing.totals).toEqual({
      notes: 1,
      questions: 1,
      answers: 1,
      replies: 0,
      upvotesReceived: 0,
      acceptedAnswers: 0,
    });
    expect(res.body.standing.allTime.points).toBe(9);
  });

  it("are linked from the author names in notes and Q&A", async () => {
    const author = await signedInStudent(server, "Kenan Linked");
    const viewer = await signedInStudent(server, "Lana Clicker");
    const questionId = await ask(author.client, unique("Is the textbook required?"));
    await answer(author.client, questionId, "I'm answering my own question here.");
    const thread = await viewer.client.get(`/api/questions/${questionId}`);
    expect(thread.body.question.authorProfileId).toBe(author.profileId);
    expect(thread.body.answers[0].authorProfileId).toBe(author.profileId);
    await shareNoteAs(author.client, unique("Linked week notes"), "", 5);
    const week = await viewer.client.get("/api/courses/1/notes/weeks/5");
    expect(week.body.week.notes[0].authorProfileId).toBe(author.profileId);
  });

  it("don't list FAQ entries a moderator wrote", async () => {
    const viewer = await signedInStudent(server, "Faris Faq");
    const moderator = await signInAs(server, `demo.moderator@${TEST_DOMAIN}`);
    const me = await moderator.get("/api/auth/me");
    const profile = await viewer.client.get(`/api/people/${me.body.viewer.publicId}`);
    expect(profile.status).toBe(200);
    expect(profile.body.questions).toEqual([]);
  });

  it("are not found for unknown or suspended students", async () => {
    const viewer = await signedInStudent(server, "Edin Unknown");
    expect((await viewer.client.get("/api/people/0123456789abcdef")).status).toBe(404);
    expect((await viewer.client.get("/api/people/not-an-id")).status).toBe(404);
    const suspended = await signedInStudent(server, "Sara Suspended");
    server.db
      .prepare("UPDATE students SET status = 'suspended' WHERE email = ?")
      .run(suspended.email);
    const res = await viewer.client.get(`/api/people/${suspended.profileId}`);
    expect(res.status).toBe(404);
    expect(res.body.error).toBe("This profile doesn't exist.");
  });

  it("let students see their private details and change their program and year", async () => {
    const own = await signedInStudent(server, "Alma Editor");
    await follow(own.client, 2);
    const profile = await own.client.get("/api/profile");
    expect(profile.body).toMatchObject({
      displayName: "Alma Editor",
      email: own.email,
      roleLabel: "Student",
      programId: 2,
      yearOfStudy: 3,
      isViewer: true,
    });
    expect(profile.body.followedCourses.map((course: { code: string }) => course.code)).toEqual([
      "CSX210",
    ]);

    const saved = await own.client.patch("/api/profile", { programId: "7", yearOfStudy: "" });
    expect(saved.status).toBe(200);
    const me = await own.client.get("/api/auth/me");
    expect(me.body.viewer).toMatchObject({
      programName: "Software Engineering",
      yearOfStudy: null,
    });

    const wrong = await own.client.patch("/api/profile", { programId: "999", yearOfStudy: "9" });
    expect(wrong.status).toBe(400);
    expect(wrong.body.fields).toEqual({
      programId: "Choose a program from the list.",
      yearOfStudy: "Choose a year from the list.",
    });
    const empty = await own.client.patch("/api/profile", {});
    expect(empty.body.fields.programId).toBe("Choose your study program.");
  });
});

describe("search", () => {
  it("needs at least two characters", async () => {
    const { client } = await signedInStudent(server, "Ivo Searcher");
    const res = await client.get("/api/search?q=a");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      query: "a",
      searched: false,
      courses: [],
      notes: [],
      questions: [],
      answers: [],
    });
    expect((await client.get("/api/search")).body.searched).toBe(false);
  });

  it("finds courses when every word appears, in any order", async () => {
    const { client } = await signedInStudent(server, "Ivo Courses");
    const res = await client.get(`/api/search?q=${encodeURIComponent("prog intro")}`);
    expect(res.body.courses).toEqual([
      {
        id: 1,
        title: "CSX101 Introduction to Programming",
        excerpt: null,
        context: "Course",
        target: { type: "course", courseId: 1 },
      },
    ]);
    const none = await client.get(`/api/search?q=${encodeURIComponent("intro calculus")}`);
    expect(none.body.courses).toEqual([]);
  });

  it("ignores accents and case in notes, questions and answers", async () => {
    const author = await signedInStudent(server, "Đurđa Hodžić");
    const { client } = await signedInStudent(server, "Ivo Finder");
    const word = `zadaćnica${counter++}`;
    const noteId = await shareNoteAs(author.client, `Rješenja ${word}`, "Sve vježbe.");
    const questionId = await ask(author.client, `Pitanje o ${word} za ispit`, 2);
    const answerId = await answer(author.client, questionId, `Pogledaj ${word} iz prošle godine.`);

    const plain = word.replace("ć", "c").toUpperCase();
    const res = await client.get(`/api/search?q=${encodeURIComponent(plain)}`);
    expect(res.body.notes).toEqual([
      {
        id: noteId,
        title: `Rješenja ${word}`,
        excerpt: "Sve vježbe.",
        context: "CSX101 · Week 3 · by Đurđa Hodžić",
        target: { type: "note", courseId: 1, offeringId: 1, weekNumber: 3, noteId: noteId },
      },
    ]);
    expect(res.body.questions).toMatchObject([
      { id: questionId, context: "CSX210 · Discussion · by Đurđa Hodžić" },
    ]);
    expect(res.body.answers).toMatchObject([
      {
        id: answerId,
        title: `Pitanje o ${word} za ispit`,
        context: "CSX210 · Answer by Đurđa Hodžić",
        target: { type: "question", questionId: questionId, answerId: answerId },
      },
    ]);
  });

  it("shows FAQ entries without a moderator's name and leaves out removed posts", async () => {
    const { client } = await signedInStudent(server, "Ivo Faq");
    const faq = await client.get(`/api/search?q=${encodeURIComponent("final exam cumulative")}`);
    expect(faq.body.questions).toMatchObject([{ context: "CSX101 · FAQ" }]);

    const author = await signedInStudent(server, "Ivo Remover");
    const word = `vanishing${counter++}`;
    const questionId = await ask(author.client, `A question about ${word} topics`);
    expect((await client.get(`/api/search?q=${word}`)).body.questions).toHaveLength(1);
    await author.client.delete(`/api/questions/${questionId}`);
    expect((await client.get(`/api/search?q=${word}`)).body.questions).toEqual([]);
  });
});

describe("search helpers", () => {
  it("fold accents and keep at most six different words", () => {
    expect(foldText("Hodžić Đurić ČŠŽ éñ")).toBe("hodzic duric csz en");
    expect(cleanQuery("  intro \n  prog  ")).toBe("intro prog");
    expect(cleanQuery("x".repeat(150))).toHaveLength(100);
    expect(queryWords("a b a c d e f g h")).toEqual(["a", "b", "c", "d", "e", "f"]);
  });
});
