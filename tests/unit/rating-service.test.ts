import { describe, expect, it } from "vitest";
import { toViewer, type Viewer } from "@/domain/identity";
import { summarizeRatings } from "@/domain/ratings";
import type { MockStore } from "@/server/adapters/mock";
import { setupServices } from "./helpers";

function viewer(store: MockStore, id: string): Viewer {
  const account = store.accounts.get(id);
  if (!account) throw new Error(`no account ${id}`);
  return toViewer(account);
}

const CURRENT = "off_csx101_2026_27_fall";

describe("rating summaries", () => {
  it("hide averages below the privacy threshold", () => {
    expect(summarizeRatings(12, 4)).toEqual({ status: "insufficient" });
    expect(summarizeRatings(0, 0)).toEqual({ status: "insufficient" });
    expect(summarizeRatings(17, 5)).toEqual({ status: "available", average: 3.4, count: 5 });
    expect(summarizeRatings(10, 3, 3)).toEqual({ status: "available", average: 3.3, count: 3 });
  });
});

describe("difficulty ratings", () => {
  it("aggregate per semester and instructor, hiding small groups", async () => {
    const { services, store } = setupServices();
    const view = await services.ratings.getDifficulty(
      viewer(store, "usr_demo_student"),
      "crs_csx101",
    );
    if (!view) throw new Error("expected difficulty");

    const row = (offeringId: string, instructorId: string) =>
      view.rows.find(
        (item) => item.offeringId === offeringId && item.instructorId === instructorId,
      );
    expect(row(CURRENT, "ins_ada")?.summary).toEqual({
      status: "available",
      average: 3.2,
      count: 6,
    });
    expect(row(CURRENT, "ins_alan")?.summary).toEqual({ status: "insufficient" });
    expect(row("off_csx101_2025_26_fall", "ins_ada")?.summary).toMatchObject({ count: 7 });
    expect(view.overall).toMatchObject({ status: "available", count: 16 });
    expect(view.rows.every((item) => item.yourScore === null)).toBe(true);
  });

  it("keep one editable rating per student, semester and instructor", async () => {
    const { services, store } = setupServices();
    const student = viewer(store, "usr_demo_student");
    expect(
      await services.ratings.rate(student, CURRENT, { instructorId: "ins_alan", score: "5" }),
    ).toEqual({
      ok: true,
      value: { score: 5 },
    });
    expect(
      (await services.ratings.rate(student, CURRENT, { instructorId: "ins_alan", score: "2" })).ok,
    ).toBe(true);
    await Promise.all(
      Array.from({ length: 3 }, () =>
        services.ratings.rate(student, CURRENT, { instructorId: "ins_alan", score: "2" }),
      ),
    );

    const mine = await services.ratings.getDifficulty(student, "crs_csx101");
    const alan = mine?.rows.find(
      (row) => row.offeringId === CURRENT && row.instructorId === "ins_alan",
    );
    // 3 seeded + 1 = 4 ratings: still hidden, but the student sees their own score.
    expect(alan).toMatchObject({ yourScore: 2, summary: { status: "insufficient" } });

    // Another student never sees someone else's score.
    const other = await services.ratings.getDifficulty(
      viewer(store, "usr_demo_admin"),
      "crs_csx101",
    );
    expect(other?.rows.every((row) => row.yourScore === null)).toBe(true);

    // The fifth rating makes the average visible.
    await services.ratings.rate(viewer(store, "usr_demo_admin"), CURRENT, {
      instructorId: "ins_alan",
      score: "4",
    });
    const after = await services.ratings.getDifficulty(student, "crs_csx101");
    expect(
      after?.rows.find((row) => row.offeringId === CURRENT && row.instructorId === "ins_alan")
        ?.summary,
    ).toEqual({ status: "available", average: 3.8, count: 5 });
  });

  it("reject invalid scores, foreign instructors and unknown semesters", async () => {
    const { services, store } = setupServices();
    const student = viewer(store, "usr_demo_student");
    for (const score of ["0", "6", "2.5", "abc", ""]) {
      const result = await services.ratings.rate(student, CURRENT, {
        instructorId: "ins_ada",
        score,
      });
      expect(result.ok).toBe(false);
    }
    expect(
      await services.ratings.rate(student, CURRENT, { instructorId: "ins_marie", score: "3" }),
    ).toEqual({
      ok: false,
      error: {
        kind: "validation",
        fieldErrors: { instructorId: ["Choose an instructor from this semester."] },
      },
    });
    expect(
      await services.ratings.rate(student, "off_missing", { instructorId: "ins_ada", score: "3" }),
    ).toEqual({
      ok: false,
      error: { kind: "not_found" },
    });
  });

  it("only allow rating semesters that have started", async () => {
    const { services, store } = setupServices("2025-09-01T10:00:00.000Z");
    const result = await services.ratings.rate(viewer(store, "usr_demo_student"), CURRENT, {
      instructorId: "ins_ada",
      score: "3",
    });
    expect(result).toEqual({ ok: false, error: { kind: "not_started" } });
  });
});
