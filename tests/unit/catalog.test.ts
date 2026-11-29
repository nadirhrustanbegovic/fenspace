import { describe, expect, it } from "vitest";
import { groupProgramsByFaculty } from "@/domain/catalog";
import { foldForSearch } from "@/domain/text";
import { createMockAdapters, createMockStore } from "@/server/adapters/mock";

function catalog() {
  return createMockAdapters({ clock: () => new Date(), store: createMockStore() }).catalog;
}

describe("program grouping", () => {
  it("lists FENS first and sorts the rest by name", () => {
    const groups = groupProgramsByFaculty(
      [
        { id: "f2", code: "BUS", name: "Business" },
        { id: "f1", code: "FENS", name: "Engineering" },
        { id: "f3", code: "ART", name: "Arts" },
        { id: "f4", code: "EMPTY", name: "Empty" },
      ],
      [
        { id: "p2", facultyId: "f1", name: "Software" },
        { id: "p1", facultyId: "f1", name: "Computer" },
        { id: "p3", facultyId: "f2", name: "Economics" },
        { id: "p4", facultyId: "f3", name: "Design" },
      ],
    );
    expect(groups.map((group) => group.facultyName)).toEqual(["Engineering", "Arts", "Business"]);
    expect(groups[0]?.programs.map((program) => program.name)).toEqual(["Computer", "Software"]);
  });
});

describe("mock catalog repository", () => {
  it("searches by code or title, ignoring case and diacritics", async () => {
    const repository = catalog();
    expect(
      (await repository.listCourses({ search: "csx 1" })).map((course) => course.code),
    ).toEqual(["CSX 101"]);
    expect(
      (await repository.listCourses({ search: "LINEAR" })).map((course) => course.code),
    ).toEqual(["MTX 204"]);
    expect(foldForSearch("Đorđe Ćatić")).toBe("dorde catic");
  });

  it("filters by program and returns courses sorted by code", async () => {
    const codes = (await catalog().listCourses({ programId: "prg_me" })).map(
      (course) => course.code,
    );
    expect(codes).toEqual([...codes].sort());
    expect(codes).toContain("MEX 220");
    expect(codes).not.toContain("CSX 101");
  });

  it("lists offerings newest first and weeks in order", async () => {
    const repository = catalog();
    const offerings = await repository.listOfferings("crs_csx101");
    expect(offerings.map((offering) => offering.periodId)).toEqual([
      "per_2026_27_fall",
      "per_2025_26_fall",
    ]);
    const weeks = await repository.listWeeks(offerings[0]?.id ?? "");
    expect(weeks.map((week) => week.weekNumber)).toEqual(
      Array.from({ length: 15 }, (_, i) => i + 1),
    );
  });

  it("returns copies so callers cannot mutate stored data", async () => {
    const repository = catalog();
    const [first] = await repository.listCourses();
    if (!first) throw new Error("expected courses");
    first.title = "Changed";
    expect((await repository.getCourse(first.id))?.title).not.toBe("Changed");
  });
});
