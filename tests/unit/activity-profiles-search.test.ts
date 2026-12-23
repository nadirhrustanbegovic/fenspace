import { describe, expect, it } from "vitest";
import { toViewer, type Viewer } from "@/domain/identity";
import { isPublicId, profileHref } from "@/domain/profiles";
import { matchesAllWords, normalizeSearchQuery, searchWords } from "@/domain/search";
import type { MockStore } from "@/server/adapters/mock";
import { MINUTE, setupServices } from "./helpers";

function viewer(store: MockStore, id: string): Viewer {
  const account = store.accounts.get(id);
  if (!account) throw new Error(`no account ${id}`);
  return toViewer(account);
}

describe("Home activity (D-40)", () => {
  it("shows others' activity in followed courses and activity on the viewer's own posts", async () => {
    const { services, store } = setupServices();
    const student = viewer(store, "usr_demo_student");
    const home = await services.activity.getHomeActivity(student);

    expect(home.followsCourses).toBe(true);
    expect(home.recent.length).toBeGreaterThan(0);
    const followed = new Set(["CSX 101", "MTX 101", "PHX 101", "EEX 201"]);
    expect(home.recent.every((item) => followed.has(item.courseCode))).toBe(true);
    expect(home.recent.every((item) => item.actorName !== "Demo Student")).toBe(true);
    const times = home.recent.map((item) => item.at.getTime());
    expect(times).toEqual([...times].sort((a, b) => b - a));
    expect(home.recent.every((item) => item.isNew)).toBe(true); // never visited Home

    expect(home.forYou).toContainEqual(
      expect.objectContaining({
        kind: "answer_to_question",
        actorName: "Adi Example",
        courseCode: "MTX 101",
        href: "/questions/q_m101_lhopital",
      }),
    );
    const answer = home.recent.find((item) => item.kind === "answer");
    expect(answer?.href).toMatch(/^\/questions\/[^#]+#answer-/);
    expect(answer?.actorProfileHref).toMatch(/^\/people\/[a-f0-9]{16}$/);

    // The person whose answer was accepted hears about it.
    const answerer = await services.activity.getHomeActivity(viewer(store, "usr_sample_08"));
    expect(answerer.forYou).toContainEqual(
      expect.objectContaining({ kind: "answer_accepted", actorName: "Demo Student" }),
    );
  });

  it("marks activity as seen up to when Home was shown, never in the future", async () => {
    const { services, store, advance } = setupServices();
    const student = viewer(store, "usr_demo_student");
    const first = await services.activity.getHomeActivity(student);
    await services.activity.markSeen(student, first.computedAt);

    const again = await services.activity.getHomeActivity(student);
    expect([...again.recent, ...again.forYou].some((item) => item.isNew)).toBe(false);

    advance(5 * MINUTE);
    const posted = await services.qa.answer(viewer(store, "usr_sample_03"), "q_c101_lab4", {
      body: "Yes, it moved to Friday next week.",
      offeringId: "",
    });
    expect(posted.ok).toBe(true);
    const later = await services.activity.getHomeActivity(student);
    expect(later.forYou[0]).toMatchObject({ kind: "answer_to_question", isNew: true });
    expect(later.recent[0]).toMatchObject({ kind: "answer", isNew: true });

    // A far-future time from the browser is clamped to now; an invalid one is ignored.
    await services.activity.markSeen(student, new Date("2099-01-01T00:00:00Z"));
    expect(store.activitySeen.get(student.id)?.getTime()).toBeLessThanOrEqual(
      Date.parse("2026-11-29T10:05:00Z"),
    );
    await services.activity.markSeen(student, new Date("not a date"));
    expect(store.activitySeen.get(student.id)).toBeInstanceOf(Date);
  });

  it("has no course activity for a student who follows nothing", async () => {
    const { services, store } = setupServices();
    const home = await services.activity.getHomeActivity(viewer(store, "usr_sample_02"));
    expect(home.followsCourses).toBe(false);
    expect(home.recent).toEqual([]);
  });
});

describe("profiles (D-40)", () => {
  it("shows a public profile without the email address", async () => {
    const { services, store } = setupServices();
    const reader = viewer(store, "usr_demo_business");
    const author = store.accounts.get("usr_sample_01")!;
    expect(isPublicId(author.publicId)).toBe(true);
    expect(profileHref(author.publicId)).toBe(`/people/${author.publicId}`);

    const profile = await services.profiles.getPublicProfile(reader, author.publicId);
    expect(profile).toMatchObject({
      displayName: "Lena Sample",
      programName: "Computer Engineering",
      isViewer: false,
    });
    expect(profile?.notes.length).toBeGreaterThan(0);
    expect(profile?.standing.totals.notes).toBeGreaterThan(0);
    const json = JSON.stringify(profile);
    expect(json).not.toContain(author.email);
    expect(json).not.toContain("usr_sample_01");

    expect(await services.profiles.getPublicProfile(reader, "0000000000000000")).toBeNull();
    expect(await services.profiles.getPublicProfile(reader, "../etc")).toBeNull();
  });

  it("doesn't show suspended students' profiles", async () => {
    const { services, store } = setupServices();
    const admin = viewer(store, "usr_demo_admin");
    const target = store.accounts.get("usr_sample_02")!;
    expect(
      (await services.admin.setStatus(admin, target.id, "suspended", { note: "Spam account." })).ok,
    ).toBe(true);
    expect(
      await services.profiles.getPublicProfile(viewer(store, "usr_demo_student"), target.publicId),
    ).toBeNull();
  });

  it("shows the student their hidden content with the moderator's reason", async () => {
    const { services, store } = setupServices();
    const author = viewer(store, "usr_sample_06");
    const own = await services.profiles.getOwnProfile(author);
    const hidden = own?.notes.find((note) => note.id === "note_c101_w6_hidden");
    expect(hidden).toMatchObject({ hidden: true });
    expect(hidden?.hiddenReason).toBeTruthy();
    expect(JSON.stringify(own)).not.toContain("@");

    const shown = await services.profiles.getPublicProfile(
      viewer(store, "usr_demo_student"),
      author.publicId,
    );
    expect(shown?.notes.map((note) => note.id)).not.toContain("note_c101_w6_hidden");
  });

  it("lets students change their program and year, but not their name", async () => {
    const { services, store } = setupServices();
    const student = viewer(store, "usr_demo_student");
    expect(
      await services.profiles.updateProfile(student, { programId: "prg_se", yearOfStudy: "3" }),
    ).toEqual({ ok: true, value: null });
    expect(store.accounts.get(student.id)).toMatchObject({ programId: "prg_se", yearOfStudy: 3 });

    expect(
      await services.profiles.updateProfile(student, { programId: "prg_se", yearOfStudy: "" }),
    ).toEqual({ ok: true, value: null });
    expect(store.accounts.get(student.id)?.yearOfStudy).toBeNull();

    expect(
      await services.profiles.updateProfile(student, { programId: "prg_nope", yearOfStudy: "9" }),
    ).toMatchObject({ ok: false, error: { kind: "validation" } });
    await services.profiles.updateProfile(student, {
      programId: "prg_ce",
      yearOfStudy: "2",
      displayName: "Someone Else",
    });
    expect(store.accounts.get(student.id)?.displayName).toBe("Demo Student");
  });
});

describe("search", () => {
  it("normalizes queries and matches every word", () => {
    expect(normalizeSearchQuery("  Recursion\u0000   examples ")).toBe("Recursion examples");
    expect(searchWords("the OS  os")).toEqual(["the", "os"]);
    expect(matchesAllWords("Recursion examples beyond factorial", ["recursion", "factor"])).toBe(
      true,
    );
    expect(matchesAllWords("Recursion examples", ["recursion", "loops"])).toBe(false);
    expect(matchesAllWords("Hodžić", ["hodzic"])).toBe(true);
  });

  it("finds visible courses, notes, questions and answers", async () => {
    const { services, store } = setupServices();
    const student = viewer(store, "usr_demo_student");

    const short = await services.search.search(student, "a");
    expect(short.searched).toBe(false);

    const recursion = await services.search.search(student, "recursion");
    expect(recursion.searched).toBe(true);
    expect(recursion.questions.map((result) => result.id)).toContain("q_c101_recursion");
    expect(recursion.questions[0]?.href).toBe("/questions/q_c101_recursion");

    const course = await services.search.search(student, "CSX 101");
    expect(course.courses[0]).toMatchObject({ title: expect.stringContaining("CSX 101") });

    // Hidden content isn't found.
    const hidden = await services.search.search(student, "Lab 3 solutions");
    expect(hidden.notes.map((result) => result.id)).not.toContain("note_c101_w6_hidden");

    const answers = await services.search.search(student, "study group");
    expect(answers.answers.map((result) => result.id)).toContain("a_c101_midterm_3");
    expect(answers.answers[0]?.href).toContain("#answer-");

    const tooLong = await services.search.search(student, "x".repeat(500));
    expect(tooLong.query.length).toBeLessThanOrEqual(100);
  });
});
