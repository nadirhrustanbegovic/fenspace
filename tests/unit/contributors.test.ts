import { describe, expect, it } from "vitest";
import { AVATAR_ANIMALS, avatarAnimalFor } from "@/domain/avatars";
import type { AcademicPeriod } from "@/domain/catalog";
import {
  contributionPoints,
  leaderboardPeriod,
  periodRange,
  rankContributions,
  type ContributionTotals,
} from "@/domain/contributors";
import { toViewer } from "@/domain/identity";
import { createServices } from "@/server/compose";
import type { MockStore } from "@/server/adapters/mock";
import { createMockStore } from "@/server/adapters/mock";
import { setupServices, TEST_CONFIG } from "./helpers";

function totals(userId: string, overrides: Partial<ContributionTotals> = {}): ContributionTotals {
  return {
    userId,
    notes: 0,
    questions: 0,
    answers: 0,
    replies: 0,
    upvotesReceived: 0,
    acceptedAnswers: 0,
    lastContributionAt: new Date("2026-11-01T00:00:00Z"),
    ...overrides,
  };
}

describe("contribution points", () => {
  it("weights notes, answers, questions, replies, upvotes and accepted answers", () => {
    expect(contributionPoints(totals("u", { notes: 1 }))).toBe(5);
    expect(contributionPoints(totals("u", { answers: 1 }))).toBe(3);
    expect(contributionPoints(totals("u", { questions: 1 }))).toBe(1);
    expect(contributionPoints(totals("u", { replies: 1 }))).toBe(1);
    expect(contributionPoints(totals("u", { upvotesReceived: 1 }))).toBe(1);
    expect(contributionPoints(totals("u", { acceptedAnswers: 1 }))).toBe(5);
    expect(
      contributionPoints(totals("u", { notes: 2, answers: 3, upvotesReceived: 4, replies: 1 })),
    ).toBe(10 + 9 + 4 + 1);
  });

  it("ranks by points, then whoever reached the score first, then by name", () => {
    const early = new Date("2026-10-05T00:00:00Z");
    const late = new Date("2026-11-05T00:00:00Z");
    const names: Record<string, string> = { a: "Zora", b: "Amar", c: "Bela", d: "Nobody" };
    const ranked = rankContributions(
      [
        totals("a", { answers: 1, lastContributionAt: late }), // 3, later
        totals("b", { answers: 1, lastContributionAt: late }), // 3, later, name first
        totals("c", { answers: 1, lastContributionAt: early }), // 3, earliest
        totals("d"), // 0 points: not listed
        totals("e", { notes: 1 }), // 5
      ],
      (id) => names[id] ?? "",
    );
    expect(ranked.map((item) => [item.userId, item.rank, item.points])).toEqual([
      ["e", 1, 5],
      ["c", 2, 3],
      ["b", 3, 3],
      ["a", 4, 3],
    ]);
  });
});

describe("leaderboard period", () => {
  const period = (id: string, startsOn: string, endsOn: string): AcademicPeriod => ({
    id,
    weekCount: 15,
    academicYear: "",
    term: "fall",
    label: id,
    startsOn,
    endsOn,
  });
  const periods = [
    period("fall-25", "2025-10-01", "2026-01-31"),
    period("spring-26", "2026-02-16", "2026-06-30"),
    period("fall-26", "2026-10-01", "2027-01-31"),
  ];

  it("uses the semester running today", () => {
    expect(leaderboardPeriod(periods, "2026-11-29")?.id).toBe("fall-26");
    expect(leaderboardPeriod(periods, "2027-01-31")?.id).toBe("fall-26");
  });

  it("between semesters, keeps the one that ended last; before any, none", () => {
    expect(leaderboardPeriod(periods, "2026-08-01")?.id).toBe("spring-26");
    expect(leaderboardPeriod(periods, "2025-01-01")).toBeNull();
  });

  it("includes the last calendar day", () => {
    expect(periodRange(periods[2] as AcademicPeriod)).toEqual({
      from: new Date("2026-10-01T00:00:00.000Z"),
      to: new Date("2027-02-01T00:00:00.000Z"),
    });
  });
});

describe("animal avatars", () => {
  it("gives a student the same animal every time", () => {
    expect(avatarAnimalFor("usr_sample_01")).toBe(avatarAnimalFor("usr_sample_01"));
    expect(AVATAR_ANIMALS).toContain(avatarAnimalFor("42"));
  });

  it("spreads students across the whole set", () => {
    const used = new Set(Array.from({ length: 300 }, (_, index) => avatarAnimalFor(`${index}`)));
    expect(used.size).toBe(AVATAR_ANIMALS.length);
  });
});

// --- Service, on a controlled store -------------------------------------------------

const IN_SEMESTER = new Date("2026-11-02T10:00:00Z");
const LAST_YEAR = new Date("2025-11-02T10:00:00Z");

/** Replaces the seeded content with a small, known scenario (Fall 2026/27 is current). */
function scenario(store: MockStore) {
  const noteTemplate = structuredClone([...store.notes.values()][0]);
  const questionTemplate = structuredClone(
    [...store.questions.values()].find((item) => item.kind === "discussion"),
  );
  const answerTemplate = structuredClone([...store.answers.values()][0]);
  const replyTemplate = structuredClone([...store.replies.values()][0]);
  if (!noteTemplate || !questionTemplate || !answerTemplate || !replyTemplate) {
    throw new Error("seed is missing content");
  }
  for (const map of [store.notes, store.questions, store.answers, store.replies, store.votes]) {
    map.clear();
  }

  const note = (id: string, authorId: string, createdAt: Date, visibility = "visible") =>
    store.notes.set(id, {
      ...structuredClone(noteTemplate),
      id,
      authorId,
      createdAt,
      visibility: visibility as "visible",
    });
  const vote = (targetType: "note" | "answer", targetId: string, voterId: string, at: Date) =>
    store.votes.set(`${targetType}:${targetId}:${voterId}`, {
      targetType,
      targetId,
      voterId,
      createdAt: at,
    });

  // Lena: a note (5) and two upvotes on it (2) = 7
  note("n_lena", "usr_sample_01", IN_SEMESTER);
  vote("note", "n_lena", "usr_sample_02", IN_SEMESTER);
  vote("note", "n_lena", "usr_sample_03", IN_SEMESTER);
  // Mia asks (1) and replies (1) = 2; Omar answers (3) and is accepted (5) = 8
  store.questions.set("q_mia", {
    ...structuredClone(questionTemplate),
    id: "q_mia",
    authorId: "usr_sample_03",
    acceptedAnswerId: "a_omar",
    visibility: "visible",
    createdAt: IN_SEMESTER,
  });
  store.answers.set("a_omar", {
    ...structuredClone(answerTemplate),
    id: "a_omar",
    questionId: "q_mia",
    authorId: "usr_sample_02",
    visibility: "visible",
    createdAt: IN_SEMESTER,
  });
  store.replies.set("r_mia", {
    ...structuredClone(replyTemplate),
    id: "r_mia",
    answerId: "a_omar",
    authorId: "usr_sample_03",
    visibility: "visible",
    createdAt: IN_SEMESTER,
  });
  // Tarik: a note last year only (5, all time)
  note("n_tarik", "usr_sample_04", LAST_YEAR);
  // Sara: a removed note and an upvote on it count for nothing
  note("n_sara", "usr_sample_05", IN_SEMESTER, "removed");
  vote("note", "n_sara", "usr_sample_01", IN_SEMESTER);
  // Kenan: suspended accounts are not listed
  note("n_kenan", "usr_sample_06", IN_SEMESTER);
  const kenan = store.accounts.get("usr_sample_06");
  if (kenan) kenan.status = "suspended";
}

function viewerOf(store: MockStore, id: string) {
  const account = store.accounts.get(id);
  if (!account) throw new Error(`no account ${id}`);
  return toViewer(account);
}

describe("contributor service", () => {
  it("ranks this semester's visible contributions", async () => {
    const { services, store } = setupServices();
    scenario(store);
    const board = await services.contributors.getLeaderboard(
      viewerOf(store, "usr_demo_student"),
      "semester",
    );
    expect(board.periodLabel).toBe("Fall 2026/27");
    expect(board.entries.map((entry) => [entry.rank, entry.displayName, entry.points])).toEqual([
      [1, "Omar Example", 8],
      [2, "Lena Sample", 7],
      [3, "Mia Placeholder", 2],
    ]);
    expect(board.entries[0]).toMatchObject({ answers: 1, acceptedAnswers: 1, isViewer: false });
    expect(board.entries[1]?.programName).toBe("Computer Engineering");
    expect(board.contributorCount).toBe(3);
    expect(board.viewerEntry).toBeNull();
    // Public data only.
    expect(JSON.stringify(board)).not.toMatch(/@|usr_/);
  });

  it("adds older contributions for all time and marks the viewer's own row", async () => {
    const { services, store } = setupServices();
    scenario(store);
    const board = await services.contributors.getLeaderboard(
      viewerOf(store, "usr_sample_03"),
      "all",
    );
    expect(board.periodLabel).toBeNull();
    expect(board.entries.map((entry) => entry.displayName)).toEqual([
      "Omar Example",
      "Lena Sample",
      "Tarik Demo",
      "Mia Placeholder",
    ]);
    expect(board.viewerEntry).toMatchObject({ rank: 4, points: 2, isViewer: true });
    expect(board.entries[3]?.animal).toBe(avatarAnimalFor("usr_sample_03"));
  });

  it("reuses a ranking for a minute", async () => {
    let now = new Date("2026-11-29T10:00:00.000Z");
    const store = createMockStore();
    const services = createServices(TEST_CONFIG, {
      store,
      clock: () => now,
      leaderboardCacheTtlMs: 60_000,
    });
    scenario(store);
    const viewer = viewerOf(store, "usr_demo_student");
    expect((await services.contributors.getLeaderboard(viewer, "semester")).contributorCount).toBe(
      3,
    );

    store.notes.delete("n_lena");
    store.votes.clear();
    expect((await services.contributors.getLeaderboard(viewer, "semester")).contributorCount).toBe(
      3,
    );
    now = new Date(now.getTime() + 61_000);
    expect((await services.contributors.getLeaderboard(viewer, "semester")).contributorCount).toBe(
      2,
    );
  });

  it("lists the seeded fictional contributors in development", async () => {
    const { services, store } = setupServices();
    const board = await services.contributors.getLeaderboard(
      viewerOf(store, "usr_demo_student"),
      "semester",
    );
    expect(board.entries.length).toBeGreaterThanOrEqual(5);
    const points = board.entries.map((entry) => entry.points);
    expect(points).toEqual([...points].sort((a, b) => b - a));
  });
});
