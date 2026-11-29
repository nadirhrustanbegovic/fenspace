import { describe, expect, it } from "vitest";
import { isEligibleStudentEmail } from "@/domain/email";
import { buildSeed, DEMO_ACCOUNT_ID_PREFIX } from "@/server/adapters/mock/seed";

const seed = buildSeed();
const ids = <T extends { id: string }>(items: T[]) => new Set(items.map((item) => item.id));

describe("fictional seed data", () => {
  it("uses obviously fictional course codes and instructor names", () => {
    for (const course of seed.courses) {
      expect(course.code).toMatch(/^[A-Z]{2}X \d{3}$/);
      expect(course.description).toMatch(/^Fictional sample course/);
    }
    for (const instructor of seed.instructors) {
      expect(instructor.displayName).toMatch(/Example|Sample|Placeholder|Demo|Fictional|Mock/);
    }
  });

  it("has consistent references between entities", () => {
    const faculties = ids(seed.faculties);
    const programs = ids(seed.programs);
    const courses = ids(seed.courses);
    const periods = ids(seed.periods);
    const instructors = ids(seed.instructors);
    const offerings = ids(seed.offerings);

    for (const program of seed.programs) expect(faculties.has(program.facultyId)).toBe(true);
    for (const course of seed.courses) {
      expect(faculties.has(course.facultyId)).toBe(true);
      for (const programId of course.programIds) expect(programs.has(programId)).toBe(true);
    }
    for (const offering of seed.offerings) {
      expect(courses.has(offering.courseId)).toBe(true);
      expect(periods.has(offering.periodId)).toBe(true);
      expect(offering.instructorIds.length).toBeGreaterThan(0);
      for (const instructorId of offering.instructorIds)
        expect(instructors.has(instructorId)).toBe(true);
    }
    for (const week of seed.weeks) expect(offerings.has(week.offeringId)).toBe(true);
  });

  it("numbers weeks 1..n without gaps or duplicates in every offering", () => {
    for (const offering of seed.offerings) {
      const numbers = seed.weeks
        .filter((week) => week.offeringId === offering.id)
        .map((week) => week.weekNumber)
        .sort((a, b) => a - b);
      expect(numbers.length).toBeGreaterThan(0);
      expect(numbers).toEqual(Array.from({ length: numbers.length }, (_, index) => index + 1));
    }
  });

  it("provides one fictional demo account per role, all eligible and unique", () => {
    const demo = seed.accounts.filter((account) => account.id.startsWith(DEMO_ACCOUNT_ID_PREFIX));
    expect(new Set(demo.map((account) => account.email)).size).toBe(demo.length);
    for (const account of demo) {
      expect(account.email.startsWith("demo.")).toBe(true);
      expect(isEligibleStudentEmail(account.email, ["student.ius.edu.ba"])).toBe(true);
      expect(ids(seed.programs).has(account.programId)).toBe(true);
    }
    expect(demo.filter((account) => account.role === "admin")).toHaveLength(1);
    expect(demo.filter((account) => account.role === "moderator")).toHaveLength(1);
  });

  it("returns an independent copy each time", () => {
    const a = buildSeed();
    const b = buildSeed();
    a.courses[0]!.title = "Mutated";
    expect(b.courses[0]?.title).not.toBe("Mutated");
  });
});
