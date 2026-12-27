import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { parseOverviewSections } from "../src/overviews.ts";
import {
  createClient,
  signedInClient,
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

const MODERATOR = `demo.moderator@${TEST_DOMAIN}`;

let questionCounter = 0;

/** Asks a discussion question in CSX101 (course 1); returns its ID. */
async function ask(client: Client, title?: string, courseId = 1): Promise<number> {
  questionCounter++;
  const res = await client.post(`/api/courses/${courseId}/questions`, {
    title: title ?? `How do I prepare for lab ${questionCounter}?`,
    details: "Any tips are welcome.",
    offeringId: null,
  });
  expect(res.status).toBe(201);
  return res.body.questionId as number;
}

async function answer(client: Client, questionId: number, body?: string): Promise<number> {
  const res = await client.post(`/api/questions/${questionId}/answers`, {
    body: body ?? "Read the lab sheet before the session.",
    offeringId: null,
  });
  expect(res.status).toBe(201);
  return res.body.answerId as number;
}

async function reply(client: Client, answerId: number, body = "Thanks, that helps!") {
  const res = await client.post(`/api/answers/${answerId}/replies`, { body: body });
  expect(res.status).toBe(201);
  return res.body.replyId as number;
}

describe("course Q&A", () => {
  it("is only for signed-in students", async () => {
    const visitor = createClient(server.baseUrl);
    expect((await visitor.get("/api/courses/1/overview")).status).toBe(401);
    expect((await visitor.get("/api/courses/1/faq")).status).toBe(401);
    expect((await visitor.get("/api/courses/1/discussion")).status).toBe(401);
    expect((await visitor.post("/api/courses/1/questions", { title: "x" })).status).toBe(401);
    expect((await visitor.put("/api/offerings/1/rating", { score: 3 })).status).toBe(401);
  });

  it("answers 404 for unknown courses, semesters and questions", async () => {
    const { client } = await signedInClient(server);
    expect((await client.get("/api/courses/999/overview")).status).toBe(404);
    expect((await client.get("/api/courses/1/faq?offering=3")).status).toBe(404);
    expect((await client.get("/api/courses/abc/discussion")).status).toBe(404);
    expect((await client.get("/api/questions/999")).status).toBe(404);
    expect((await client.post("/api/courses/999/questions", {})).status).toBe(404);
  });
});

describe("course overview", () => {
  it("shows the semester's sections with their sources", async () => {
    const { client } = await signedInClient(server);
    const res = await client.get("/api/courses/1/overview");
    expect(res.status).toBe(200);
    expect(res.body.selected.id).toBe(1);
    const sections = res.body.overview.sections;
    expect(sections.map((section: { kind: string }) => section.kind)).toEqual([
      "assessment",
      "attendance",
      "resources",
      "advice",
    ]);
    expect(sections[0].source).toBe("official");
    expect(sections[0].items[0]).toEqual({ component: "Final exam", weightPercent: 40 });
    expect(sections[3].source).toBe("student");

    const past = await client.get("/api/courses/1/overview?offering=2");
    expect(past.body.selected.id).toBe(2);
    expect(past.body.overview).toBeNull();
  });

  it("skips stored sections that don't have the expected shape", () => {
    const sections = parseOverviewSections(
      JSON.stringify([
        { kind: "assessment", source: "official", sourceNote: "S", items: [{ component: "X" }] },
        { kind: "attendance", source: "rumour", text: "Hi" },
        { kind: "video", source: "official", text: "?" },
        "text",
        {
          kind: "resources",
          source: "student",
          sourceNote: 5,
          items: ["Book", 7, "", "Slides"],
        },
        { kind: "advice", source: "official", sourceNote: "S", text: "  Start early.  " },
      ]),
    );
    expect(sections).toEqual([
      { kind: "resources", source: "student", sourceNote: "", items: ["Book", "Slides"] },
      { kind: "advice", source: "official", sourceNote: "S", text: "Start early." },
    ]);
    expect(parseOverviewSections("not json")).toEqual([]);
    expect(parseOverviewSections('{"kind":"advice"}')).toEqual([]);
  });
});

describe("difficulty ratings", () => {
  it("are listed per semester with a known instructor, newest first", async () => {
    const { client } = await signedInClient(server);
    const res = await client.get("/api/courses/1/overview");
    const rows = res.body.difficulty.rows;
    expect(rows.map((row: { offeringId: number }) => row.offeringId)).toEqual([1, 2]);
    expect(rows[0].instructorName).toBe("Ana Example");
    expect(rows[0].canRate).toBe(true);
    expect(res.body.difficulty.threshold).toBe(5);

    // MTX101 has no instructor listed, so nothing can be rated.
    const noInstructor = await client.get("/api/courses/3/overview");
    expect(noInstructor.body.difficulty.rows).toEqual([]);
    expect(noInstructor.body.difficulty.overall).toEqual({ status: "insufficient" });
    const refused = await client.put("/api/offerings/4/rating", { score: 3 });
    expect(refused.status).toBe(400);
    expect(refused.body.error).toBe("No instructor is listed for this semester yet.");
  });

  it("accept whole numbers from 1 to 5 only", async () => {
    const { client } = await signedInClient(server);
    const wrong = [0, 6, 2.5, "x", null];
    for (let i = 0; i < wrong.length; i++) {
      const res = await client.put("/api/offerings/5/rating", { score: wrong[i] });
      expect(res.status).toBe(400);
      expect(res.body.fields.score).toBe("Choose a difficulty from 1 to 5.");
    }
    expect((await client.put("/api/offerings/999/rating", { score: 3 })).status).toBe(404);
  });

  it("are one per student and semester, and can be changed", async () => {
    const { client } = await signedInClient(server);
    expect((await client.put("/api/offerings/5/rating", { score: 2 })).status).toBe(200);
    const changed = await client.put("/api/offerings/5/rating", { score: "4" });
    expect(changed.status).toBe(200);
    expect(changed.body.difficulty.rows[0].yourScore).toBe(4);
    const rows = server.db
      .prepare("SELECT score FROM difficulty_ratings WHERE offering_id = 5")
      .all() as { score: number }[];
    expect(rows).toEqual([{ score: 4 }]);
  });

  it("show an average only from five ratings on, never who rated", async () => {
    const scores = [1, 2, 4, 5];
    const raters: Client[] = [];
    for (let i = 0; i < scores.length; i++) {
      const { client } = await signedInClient(server);
      await client.put("/api/offerings/3/rating", { score: scores[i] });
      raters.push(client);
    }
    const fourth = await raters[0].get("/api/courses/2/overview");
    expect(fourth.body.difficulty.rows[0].summary).toEqual({ status: "insufficient" });
    expect(fourth.body.difficulty.rows[0].yourScore).toBe(1);

    const { client: fifth } = await signedInClient(server);
    const res = await fifth.put("/api/offerings/3/rating", { score: 5 });
    expect(res.body.difficulty.rows[0].summary).toEqual({
      status: "available",
      average: 3.4,
      count: 5,
    });
    expect(res.body.difficulty.overall.status).toBe("available");
    expect(JSON.stringify(res.body)).not.toContain("student_id");

    const someoneElse = await signedInClient(server);
    const view = await someoneElse.client.get("/api/courses/2/overview");
    expect(view.body.difficulty.rows[0].yourScore).toBeNull();
  });

  it("open once the semester has started", async () => {
    // Two months before the demo's current semester starts.
    const early = await startTestServer(() => new Date(TEST_NOW.getTime() - 60 * 86400000));
    try {
      const { client } = await signedInClient(early);
      const overview = await client.get("/api/courses/1/overview?offering=1");
      expect(overview.body.difficulty.rows[0].canRate).toBe(false);
      const res = await client.put("/api/offerings/1/rating", { score: 3 });
      expect(res.status).toBe(400);
      expect(res.body.error).toBe("You can rate this semester once it has started.");
    } finally {
      await early.close();
    }
  });
});

describe("FAQ", () => {
  it("lists the course's entries with their answers by votes", async () => {
    const { client } = await signedInClient(server);
    const res = await client.get("/api/courses/1/faq");
    expect(res.status).toBe(200);
    expect(res.body.canManage).toBe(false);
    const titles = res.body.faq.map((entry: { title: string }) => entry.title);
    expect(titles.slice(0, 2)).toEqual([
      "How is the course assessed?",
      "Is the final exam cumulative?",
    ]);
    const first = res.body.faq[0];
    expect(first.askedBy).toBeNull();
    expect(first.answers[0].authorName).toBe("Demo Business Student");
    expect(first.answers[0].periodLabel).toMatch(/^(Fall|Spring) \d{4}\/\d{2}$/);
    expect(first.answers[0].replies).toEqual([]);
    expect(JSON.stringify(res.body)).not.toContain("@");
  });

  it("entries are added and edited by moderators only", async () => {
    const { client: student } = await signedInClient(server);
    const entry = { title: "Are old exams available?", details: "" };
    expect((await student.post("/api/courses/2/faq", entry)).status).toBe(403);

    const moderator = await signInAs(server, MODERATOR);
    const short = await moderator.post("/api/courses/2/faq", { title: "Exams?" });
    expect(short.status).toBe(400);
    expect(short.body.fields.title).toMatch(/at least 10 characters/);
    const created = await moderator.post("/api/courses/2/faq", entry);
    expect(created.status).toBe(201);
    const id = created.body.questionId;

    const list = await moderator.get("/api/courses/2/faq");
    expect(list.body.canManage).toBe(true);
    expect(list.body.faq[0].title).toBe("Are old exams available?");

    expect((await student.patch(`/api/questions/${id}`, entry)).status).toBe(403);
    const edited = await moderator.patch(`/api/questions/${id}`, {
      title: "Are past exams available?",
      details: "x".repeat(1001),
    });
    expect(edited.body.fields.details).toBe("Use at most 1000 characters.");
    expect(
      (await moderator.patch(`/api/questions/${id}`, { title: "Are past exams available?" }))
        .status,
    ).toBe(200);
    expect((await moderator.delete(`/api/questions/${id}`)).status).toBe(403);
  });

  it("entries take answers, but no question votes or accepted answers", async () => {
    const { client } = await signedInClient(server);
    const faq = (await client.get("/api/courses/1/faq")).body.faq;
    const id = faq[1].id;
    const answerId = await answer(client, id, "Yes, it covers every chapter of the course.");
    const thread = await client.get(`/api/questions/${id}`);
    expect(thread.body.question.kind).toBe("faq");
    expect(thread.body.question.canVote).toBe(false);
    expect(thread.body.question.canAccept).toBe(false);
    expect(thread.body.question.authorName).toBeNull();
    expect(thread.body.answers[0].id).toBe(answerId);

    const { client: other } = await signedInClient(server);
    expect((await other.put(`/api/questions/${id}/vote`, { voted: true })).status).toBe(400);
    expect((await client.put(`/api/questions/${id}/accepted`, { answerId: answerId })).status).toBe(
      400,
    );
  });
});

describe("discussion questions", () => {
  it("check the title, details and semester", async () => {
    const { client } = await signedInClient(server);
    const short = await client.post("/api/courses/1/questions", { title: "  Help  " });
    expect(short.status).toBe(400);
    expect(short.body.fields.title).toBe(
      "Use at least 10 characters so others understand the question.",
    );
    const empty = await client.post("/api/courses/1/questions", {});
    expect(empty.body.fields.title).toBe("Write your question.");

    const long = await client.post("/api/courses/1/questions", {
      title: "A question that is long enough",
      details: "x".repeat(5001),
      offeringId: 3,
    });
    expect(long.body.fields.details).toBe("Use at most 5000 characters.");
    // Offering 3 is a semester of CSX210, not CSX101.
    expect(long.body.fields.offeringId).toBe("Choose a semester from the list.");

    const odd = await client.post("/api/courses/1/questions", {
      title: "A question that is long enough",
      offeringId: "abc",
    });
    expect(odd.body.fields.offeringId).toBe("Choose a semester from the list.");
  });

  it("appear in the course's discussion, newest first", async () => {
    const { client } = await signedInClient(server);
    const id = await ask(client, "Where are the lab sheets   posted?");
    const tagged = await client.post("/api/courses/4/questions", {
      title: "Which chapters are in the midterm?",
      details: "Line one\n\nLine two",
      offeringId: 5,
    });
    expect(tagged.status).toBe(201);

    const list = await client.get("/api/courses/1/discussion");
    expect(list.status).toBe(200);
    expect(list.body.discussion.sort).toBe("latest");
    const first = list.body.discussion.items[0];
    expect(first).toMatchObject({
      id: id,
      title: "Where are the lab sheets posted?",
      excerpt: "Any tips are welcome.",
      authorName: "Lena Sample",
      voteCount: 0,
      answerCount: 0,
      resolved: false,
      locked: false,
    });

    const other = await client.get("/api/courses/4/discussion");
    expect(other.body.discussion.items[0].periodLabel).toMatch(/^(Fall|Spring) /);
    expect(other.body.discussion.items[0].excerpt).toBe("Line one Line two");
    const thread = await client.get(`/api/questions/${tagged.body.questionId}`);
    expect(thread.body.question.details).toBe("Line one\n\nLine two");
  });

  it("sort by votes, filter unanswered and come in pages of ten", async () => {
    const { client } = await signedInClient(server);
    const { client: voter } = await signedInClient(server);
    const ids: number[] = [];
    for (let i = 0; i < 12; i++) {
      ids.push(await ask(client, `Sorting question number ${i + 1}`, 5));
    }
    await voter.put(`/api/questions/${ids[3]}/vote`, { voted: true });
    await answer(voter, ids[4]);

    const latest = (await client.get("/api/courses/5/discussion")).body.discussion;
    expect(latest.total).toBe(12);
    expect(latest.pageCount).toBe(2);
    expect(latest.items).toHaveLength(10);
    expect(latest.items[0].id).toBe(ids[11]);

    const second = (await client.get("/api/courses/5/discussion?page=2")).body.discussion;
    expect(second.page).toBe(2);
    expect(second.items.map((item: { id: number }) => item.id)).toEqual([ids[1], ids[0]]);
    const tooFar = (await client.get("/api/courses/5/discussion?page=99")).body.discussion;
    expect(tooFar.page).toBe(2);

    const popular = (await client.get("/api/courses/5/discussion?sort=popular")).body.discussion;
    expect(popular.items[0].id).toBe(ids[3]);
    expect(popular.items[0].voteCount).toBe(1);

    const unanswered = (await client.get("/api/courses/5/discussion?sort=unanswered")).body
      .discussion;
    expect(unanswered.total).toBe(11);
    expect(unanswered.items.map((item: { id: number }) => item.id)).not.toContain(ids[4]);

    const unknown = (await client.get("/api/courses/5/discussion?sort=oldest")).body.discussion;
    expect(unknown.sort).toBe("latest");
  });

  it("can be edited and removed by the asker only", async () => {
    const { client: asker } = await signedInClient(server);
    const { client: other } = await signedInClient(server);
    const id = await ask(asker);

    const own = (await asker.get(`/api/questions/${id}`)).body.question;
    expect(own).toMatchObject({ isOwn: true, canEdit: true, canRemove: true, canAccept: true });
    const theirs = (await other.get(`/api/questions/${id}`)).body.question;
    expect(theirs).toMatchObject({ isOwn: false, canEdit: false, canRemove: false });

    const change = { title: "How should I prepare for the labs?", details: "" };
    expect((await other.patch(`/api/questions/${id}`, change)).status).toBe(403);
    expect((await other.delete(`/api/questions/${id}`)).status).toBe(403);
    expect((await asker.patch(`/api/questions/${id}`, change)).status).toBe(200);
    const edited = (await asker.get(`/api/questions/${id}`)).body.question;
    expect(edited).toMatchObject({ title: change.title, details: null });

    const removed = await asker.delete(`/api/questions/${id}`);
    expect(removed.body).toEqual({ status: "removed", courseId: 1 });
    expect((await asker.get(`/api/questions/${id}`)).status).toBe(404);
    const list = (await asker.get("/api/courses/1/discussion")).body.discussion.items;
    expect(list.map((item: { id: number }) => item.id)).not.toContain(id);
  });

  it("can be upvoted by others, once each", async () => {
    const { client: asker } = await signedInClient(server);
    const { client: other } = await signedInClient(server);
    const id = await ask(asker);
    expect((await asker.put(`/api/questions/${id}/vote`, { voted: true })).status).toBe(403);
    await other.put(`/api/questions/${id}/vote`, { voted: true });
    const again = await other.put(`/api/questions/${id}/vote`, { voted: true });
    expect(again.body).toEqual({ voteCount: 1, voted: true });
    const off = await other.put(`/api/questions/${id}/vote`, { voted: false });
    expect(off.body).toEqual({ voteCount: 0, voted: false });
    expect((await other.put(`/api/questions/${id}/vote`, { voted: "yes" })).status).toBe(400);
  });

  it("hidden questions aren't shown", async () => {
    const { client } = await signedInClient(server);
    const id = await ask(client);
    server.db.prepare("UPDATE questions SET visibility = 'hidden' WHERE question_id = ?").run(id);
    expect((await client.get(`/api/questions/${id}`)).status).toBe(404);
    expect(
      (await client.post(`/api/questions/${id}/answers`, { body: "Long enough?" })).status,
    ).toBe(404);
  });
});

describe("answers and replies", () => {
  it("check their text", async () => {
    const { client } = await signedInClient(server);
    const id = await ask(client);
    const short = await client.post(`/api/questions/${id}/answers`, { body: "Yes." });
    expect(short.status).toBe(400);
    expect(short.body.fields.body).toBe("Use at least 10 characters.");
    const empty = await client.post(`/api/questions/${id}/answers`, { body: "   " });
    expect(empty.body.fields.body).toBe("Write your answer.");
    const wrongSemester = await client.post(`/api/questions/${id}/answers`, {
      body: "Long enough answer",
      offeringId: 5,
    });
    expect(wrongSemester.body.fields.offeringId).toBe("Choose a semester from the list.");

    const answerId = await answer(client, id);
    const shortReply = await client.post(`/api/answers/${answerId}/replies`, { body: "k" });
    expect(shortReply.body.fields.body).toBe("Use at least 2 characters.");
    const control = await client.post(`/api/answers/${answerId}/replies`, { body: "Hi\u0007" });
    expect(control.body.fields.body).toBe("The reply contains characters that aren't allowed.");
  });

  it("show up in the question's thread", async () => {
    const { client: asker } = await signedInClient(server);
    const { client: helper } = await signedInClient(server);
    const id = await ask(asker);
    const posted = await helper.post(`/api/questions/${id}/answers`, {
      body: "Go to every lab session.",
      offeringId: 2,
    });
    const replyId = await reply(asker, posted.body.answerId, "Thanks!\nWill do.");

    const thread = (await asker.get(`/api/questions/${id}`)).body;
    expect(thread.course).toEqual({ id: 1, code: "CSX101", title: "Introduction to Programming" });
    expect(thread.defaultOfferingId).toBe(1);
    expect(thread.semesterOptions.map((option: { id: number }) => option.id)).toEqual([1, 2]);
    expect(thread.question.answerCount).toBe(1);
    const shown = thread.answers[0];
    expect(shown).toMatchObject({
      body: "Go to every lab session.",
      authorName: "Lena Sample",
      edited: false,
      canVote: true,
      isOwn: false,
      isAccepted: false,
      canReply: true,
      replyCount: 1,
    });
    expect(shown.periodLabel).toMatch(/^(Fall|Spring) /);
    expect(shown.replies[0]).toMatchObject({ id: replyId, body: "Thanks!\nWill do.", isOwn: true });
  });

  it("can be edited and removed by their authors only", async () => {
    const { client: asker } = await signedInClient(server);
    const { client: helper } = await signedInClient(server);
    const id = await ask(asker);
    const answerId = await answer(helper, id);
    const replyId = await reply(asker, answerId);

    expect((await asker.patch(`/api/answers/${answerId}`, { body: "Changed answer" })).status).toBe(
      403,
    );
    expect((await helper.patch(`/api/replies/${replyId}`, { body: "Changed" })).status).toBe(403);
    expect((await asker.delete(`/api/answers/${answerId}`)).status).toBe(403);
    expect((await helper.delete(`/api/replies/${replyId}`)).status).toBe(403);

    expect(
      (await helper.patch(`/api/answers/${answerId}`, { body: "Changed answer" })).status,
    ).toBe(200);
    expect((await asker.patch(`/api/replies/${replyId}`, { body: "Changed reply" })).status).toBe(
      200,
    );
    const thread = (await asker.get(`/api/questions/${id}`)).body;
    expect(thread.answers[0]).toMatchObject({ body: "Changed answer", edited: true });
    expect(thread.answers[0].replies[0]).toMatchObject({ body: "Changed reply", edited: true });

    expect((await asker.delete(`/api/replies/${replyId}`)).status).toBe(200);
    expect((await helper.delete(`/api/answers/${answerId}`)).status).toBe(200);
    const after = (await asker.get(`/api/questions/${id}`)).body;
    expect(after.answers).toEqual([]);
    expect(after.question.answerCount).toBe(0);
  });

  it("removed answers stay as placeholders while replies remain", async () => {
    const { client: asker } = await signedInClient(server);
    const { client: helper } = await signedInClient(server);
    const id = await ask(asker);
    const answerId = await answer(helper, id);
    const replyId = await reply(asker, answerId);
    await helper.delete(`/api/answers/${answerId}`);

    const thread = (await asker.get(`/api/questions/${id}`)).body;
    expect(thread.answers[0]).toMatchObject({
      removed: true,
      body: null,
      authorName: null,
      canVote: false,
      canReply: false,
    });
    expect(thread.answers[0].replies[0]).toMatchObject({
      id: replyId,
      isOwn: false,
      canVote: false,
    });
    expect(thread.question.answerCount).toBe(0);
    expect((await asker.post(`/api/answers/${answerId}/replies`, { body: "Hello" })).status).toBe(
      404,
    );
    expect((await helper.put(`/api/replies/${replyId}/vote`, { voted: true })).status).toBe(404);
  });

  it("can be upvoted by others, not by their authors", async () => {
    const { client: asker } = await signedInClient(server);
    const { client: helper } = await signedInClient(server);
    const id = await ask(asker);
    const answerId = await answer(helper, id);
    const replyId = await reply(asker, answerId);

    expect((await helper.put(`/api/answers/${answerId}/vote`, { voted: true })).status).toBe(403);
    expect((await asker.put(`/api/replies/${replyId}/vote`, { voted: true })).status).toBe(403);
    expect((await asker.put(`/api/answers/${answerId}/vote`, { voted: true })).body).toEqual({
      voteCount: 1,
      voted: true,
    });
    expect((await helper.put(`/api/replies/${replyId}/vote`, { voted: true })).body).toEqual({
      voteCount: 1,
      voted: true,
    });
    const thread = (await asker.get(`/api/questions/${id}`)).body;
    expect(thread.answers[0].viewerHasVoted).toBe(true);
    expect(thread.answers[0].replies[0].voteCount).toBe(1);
  });
});

describe("accepted answers", () => {
  it("are chosen by the asker only, and differ from the top-voted answer", async () => {
    const { client: asker } = await signedInClient(server);
    const { client: first } = await signedInClient(server);
    const { client: second } = await signedInClient(server);
    const id = await ask(asker);
    const accepted = await answer(first, id, "The first answer to accept.");
    const popular = await answer(second, id, "The second answer with votes.");
    await asker.put(`/api/answers/${popular}/vote`, { voted: true });
    await first.put(`/api/answers/${popular}/vote`, { voted: true });

    expect((await first.put(`/api/questions/${id}/accepted`, { answerId: accepted })).status).toBe(
      403,
    );
    const otherId = await ask(asker);
    const elsewhere = await answer(first, otherId);
    expect((await asker.put(`/api/questions/${id}/accepted`, { answerId: elsewhere })).status).toBe(
      400,
    );
    expect((await asker.put(`/api/questions/${id}/accepted`, { answerId: "x" })).status).toBe(400);

    const res = await asker.put(`/api/questions/${id}/accepted`, { answerId: accepted });
    expect(res.body).toEqual({ acceptedAnswerId: accepted });

    const thread = (await second.get(`/api/questions/${id}`)).body;
    expect(thread.question.resolved).toBe(true);
    expect(thread.answers.map((item: { id: number }) => item.id)).toEqual([accepted, popular]);
    expect(thread.answers[0]).toMatchObject({ isAccepted: true, isTopVoted: false });
    expect(thread.answers[1]).toMatchObject({ isAccepted: false, isTopVoted: true });
    const summary = (await asker.get("/api/courses/1/discussion")).body.discussion.items.find(
      (item: { id: number }) => item.id === id,
    );
    expect(summary.resolved).toBe(true);

    const cleared = await asker.put(`/api/questions/${id}/accepted`, { answerId: null });
    expect(cleared.body).toEqual({ acceptedAnswerId: null });
    expect((await asker.get(`/api/questions/${id}`)).body.question.resolved).toBe(false);
  });

  it("are cleared when their author removes them", async () => {
    const { client: asker } = await signedInClient(server);
    const { client: helper } = await signedInClient(server);
    const id = await ask(asker);
    const answerId = await answer(helper, id);
    await asker.put(`/api/questions/${id}/accepted`, { answerId: answerId });
    await helper.delete(`/api/answers/${answerId}`);
    const row = server.db
      .prepare("SELECT accepted_answer_id FROM questions WHERE question_id = ?")
      .get(id) as { accepted_answer_id: number | null };
    expect(row.accepted_answer_id).toBeNull();
  });
});

describe("moderators", () => {
  it("lock discussions: no new answers or replies, but votes still count", async () => {
    const { client: asker } = await signedInClient(server);
    const moderator = await signInAs(server, MODERATOR);
    const id = await ask(asker);
    const answerId = await answer(moderator, id);

    const reason = "Heated thread, cooling off";
    expect(
      (await asker.put(`/api/questions/${id}/lock`, { locked: true, reason: reason })).status,
    ).toBe(403);
    expect(
      (await moderator.put(`/api/questions/${id}/lock`, { locked: "yes", reason: reason })).status,
    ).toBe(400);
    // Like every moderator action, locking needs a reason (D-51).
    const noReason = await moderator.put(`/api/questions/${id}/lock`, { locked: true });
    expect(noReason.status).toBe(400);
    expect(noReason.body.fields).toEqual({ reason: "Give a short reason." });
    expect(
      (await moderator.put(`/api/questions/${id}/lock`, { locked: true, reason: reason })).body,
    ).toEqual({ locked: true });

    const thread = (await asker.get(`/api/questions/${id}`)).body;
    expect(thread.question).toMatchObject({ locked: true, canAnswer: false, canLock: false });
    expect(thread.answers[0].canReply).toBe(false);
    const blocked = await asker.post(`/api/questions/${id}/answers`, {
      body: "Long enough answer",
    });
    expect(blocked.status).toBe(409);
    expect(blocked.body.error).toMatch(/locked/);
    expect((await asker.post(`/api/answers/${answerId}/replies`, { body: "Hello" })).status).toBe(
      409,
    );
    expect((await asker.put(`/api/answers/${answerId}/vote`, { voted: true })).status).toBe(200);

    await moderator.put(`/api/questions/${id}/lock`, { locked: false, reason: "Calmer now" });
    expect((await asker.post(`/api/answers/${answerId}/replies`, { body: "Hello" })).status).toBe(
      201,
    );
    const actions = server.db
      .prepare(
        "SELECT action, reason FROM audit_log WHERE target_type = 'question' AND target_id = ?",
      )
      .all(String(id)) as { action: string; reason: string }[];
    expect(actions).toEqual([
      { action: "question.lock", reason: reason },
      { action: "question.unlock", reason: "Calmer now" },
    ]);
  });

  it("move discussion questions into the FAQ, keeping the asker and answers", async () => {
    const { client: asker } = await signedInClient(server);
    const moderator = await signInAs(server, MODERATOR);
    const id = await ask(asker, "Do we get the exam dates early?", 4);
    await answer(moderator, id, "Yes, in the first week of the semester.");

    expect((await asker.post(`/api/questions/${id}/promote`)).status).toBe(403);
    const moderatorView = (await moderator.get(`/api/questions/${id}`)).body.question;
    expect(moderatorView.canPromote).toBe(true);
    expect((await moderator.post(`/api/questions/${id}/promote`)).body).toEqual({
      status: "promoted",
    });
    expect((await moderator.post(`/api/questions/${id}/promote`)).status).toBe(409);

    const faq = (await asker.get("/api/courses/4/faq")).body.faq;
    const entry = faq.find((item: { id: number }) => item.id === id);
    expect(entry.askedBy).toBe("Lena Sample");
    expect(entry.answers[0].body).toBe("Yes, in the first week of the semester.");
    const discussion = (await asker.get("/api/courses/4/discussion")).body.discussion.items;
    expect(discussion.map((item: { id: number }) => item.id)).not.toContain(id);

    const thread = (await asker.get(`/api/questions/${id}`)).body.question;
    expect(thread).toMatchObject({ kind: "faq", promoted: true, authorName: "Lena Sample" });
    expect(thread.canEdit).toBe(false);
  });
});

describe("posting limit", () => {
  it("allows 30 questions, answers and replies per hour", async () => {
    const { client } = await signedInClient(server);
    const id = await ask(client);
    for (let i = 0; i < 29; i++) {
      await answer(client, id, `Answer number ${i + 1} here`);
    }
    const res = await client.post(`/api/questions/${id}/answers`, { body: "One answer too many" });
    expect(res.status).toBe(429);
    expect(res.body.error).toMatch(/^You've posted a lot recently\. Try again in \d+ minutes?\.$/);
    expect(res.body.retryAfterSeconds).toBeGreaterThan(0);
  });
});
