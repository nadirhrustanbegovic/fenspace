import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Catalog } from "../src/catalog.ts";
import { leaderboardSemester } from "../src/contributors.ts";
import {
  shareNoteAs,
  signedInStudent,
  startTestServer,
  TEST_NOW,
  type TestServer,
} from "./helpers.ts";

// A server of its own, so the rankings only hold what these tests post. The demo data adds
// two FAQ entries (demo moderator) and one answer (demo business student), dated before the
// current semester: they count for all time only.
let server: TestServer;
let ticks = 0;

beforeAll(async () => {
  server = await startTestServer(() => new Date(TEST_NOW.getTime() + ticks++ * 1000));
});

afterAll(async () => {
  await server.close();
});

type Entry = { name: string; points: number; rank: number };

function names(entries: Entry[]): string[] {
  return entries.map((entry) => entry.name);
}

describe("Top Contributors", () => {
  it("adds up points for posts, upvotes and accepted answers", async () => {
    const sharer = await signedInStudent(server, "Amila Sharer");
    const asker = await signedInStudent(server, "Bakir Asker");

    // Amila: note 5, answer 3, upvote on the note 1, accepted answer 5 = 14.
    const noteId = await shareNoteAs(sharer.client, "Week 1 summary");
    const question = await asker.client.post("/api/courses/1/questions", {
      title: "Which IDE do we use in the labs?",
      details: "",
      offeringId: null,
    });
    const questionId = question.body.questionId;
    const answered = await sharer.client.post(`/api/questions/${questionId}/answers`, {
      body: "The lab computers have VS Code.",
      offeringId: null,
    });
    await asker.client.put(`/api/notes/${noteId}/vote`, { voted: true });
    await asker.client.put(`/api/questions/${questionId}/accepted`, {
      answerId: answered.body.answerId,
    });
    // Bakir: question 1, reply 1 = 2. Votes he casts don't count for him.
    await asker.client.post(`/api/answers/${answered.body.answerId}/replies`, {
      body: "Thanks!",
    });

    const board = await sharer.client.get("/api/contributors");
    expect(board.status).toBe(200);
    expect(board.body.period).toBe("semester");
    expect(board.body.periodLabel).toMatch(/^(Fall|Spring) \d{4}\/\d{2}$/);
    expect(names(board.body.entries)).toEqual(["Amila Sharer", "Bakir Asker"]);
    expect(board.body.entries[0]).toEqual({
      rank: 1,
      name: "Amila Sharer",
      profileId: sharer.profileId,
      programName: "Computer Engineering",
      points: 14,
      notes: 1,
      questions: 0,
      answers: 1,
      replies: 0,
      upvotesReceived: 1,
      acceptedAnswers: 1,
      isViewer: true,
    });
    expect(board.body.entries[1]).toMatchObject({ points: 2, questions: 1, replies: 1 });
    expect(board.body.viewerEntry).toMatchObject({ rank: 1, points: 14 });
    expect(board.body.contributorCount).toBe(2);
    expect(board.body.pointValues).toEqual({
      note: 5,
      answer: 3,
      question: 1,
      reply: 1,
      upvote: 1,
      acceptedAnswer: 5,
    });
    expect(JSON.stringify(board.body)).not.toContain(sharer.email);

    // All time also counts the demo posts from before this semester. The demo moderator and
    // Bakir both have 2 points; the moderator reached them first.
    const allTime = await sharer.client.get("/api/contributors?period=all");
    expect(allTime.body.periodLabel).toBeNull();
    expect(names(allTime.body.entries)).toEqual([
      "Amila Sharer",
      "Demo Business Student",
      "Demo Moderator",
      "Bakir Asker",
    ]);
  });

  it("ranks whoever reached the score first higher on a tie", async () => {
    const first = await signedInStudent(server, "Zara Early");
    const second = await signedInStudent(server, "Adi Later");
    await first.client.post("/api/courses/2/questions", {
      title: "Is the midterm open book?",
      details: "",
      offeringId: null,
    });
    await second.client.post("/api/courses/2/questions", {
      title: "Are there extra credit tasks?",
      details: "",
      offeringId: null,
    });
    const board = await second.client.get("/api/contributors");
    const ranked = names(board.body.entries);
    expect(ranked.indexOf("Zara Early")).toBeLessThan(ranked.indexOf("Adi Later"));
    expect(board.body.viewerEntry).toMatchObject({ name: "Adi Later", points: 1, isViewer: true });
  });

  it("drops removed posts and suspended students", async () => {
    const student = await signedInStudent(server, "Mia Remover");
    const viewer = await signedInStudent(server, "Lea Watcher");
    const asked = await student.client.post("/api/courses/3/questions", {
      title: "How many quizzes are there this term?",
      details: "",
      offeringId: null,
    });
    expect(names((await viewer.client.get("/api/contributors")).body.entries)).toContain(
      "Mia Remover",
    );
    await student.client.delete(`/api/questions/${asked.body.questionId}`);
    expect(names((await viewer.client.get("/api/contributors")).body.entries)).not.toContain(
      "Mia Remover",
    );

    const suspended = await signedInStudent(server, "Ena Suspended");
    await shareNoteAs(suspended.client, "Week 2 summary");
    server.db
      .prepare("UPDATE students SET status = 'suspended' WHERE email = ?")
      .run(suspended.email);
    const board = await viewer.client.get("/api/contributors");
    expect(names(board.body.entries)).not.toContain("Ena Suspended");
    expect(board.body.viewerEntry).toBeNull();
  });
});

describe("the leaderboard semester", () => {
  const catalog: Catalog = {
    courses: [],
    courseById: {},
    offerings: [],
    professorNames: {},
    periodById: {
      1: {
        id: 1,
        label: "Fall 2026/27",
        startsOn: "2026-10-01",
        endsOn: "2027-01-31",
        weekCount: 15,
      },
      2: {
        id: 2,
        label: "Spring 2026/27",
        startsOn: "2027-02-16",
        endsOn: "2027-06-30",
        weekCount: 14,
      },
    },
  };

  it("is the one running today, else the latest that has started, else none", () => {
    expect(leaderboardSemester(catalog, "2026-11-10")?.label).toBe("Fall 2026/27");
    expect(leaderboardSemester(catalog, "2027-02-05")?.label).toBe("Fall 2026/27");
    expect(leaderboardSemester(catalog, "2027-07-15")?.label).toBe("Spring 2026/27");
    expect(leaderboardSemester(catalog, "2026-09-01")).toBeNull();
  });
});
