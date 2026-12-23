import { describe, expect, it } from "vitest";
import {
  duplicateKeyName,
  joinName,
  parseRole,
  parseStatus,
  parseWeekId,
  periodFromSemester,
  splitDisplayName,
  toDbId,
  toDbIds,
  usernameFromEmail,
  weekId,
} from "@/server/adapters/mysql/mapping";

describe("database IDs", () => {
  it("accepts positive INT values only", () => {
    expect(toDbId("1")).toBe(1);
    expect(toDbId("2147483647")).toBe(2147483647);
    for (const value of ["0", "-1", "01", "1.5", "1e3", " 1", "abc", "2147483648", "", null]) {
      expect(toDbId(value)).toBeNull();
    }
  });

  it("filters and de-duplicates lists", () => {
    expect(toDbIds(["3", "x", "3", "7"])).toEqual([3, 7]);
    expect(toDbIds(["usr_demo_student"])).toEqual([]);
  });

  it("round-trips week IDs", () => {
    expect(weekId("12", 3)).toBe("12-3");
    expect(parseWeekId("12-3")).toEqual({ offeringId: 12, weekNumber: 3 });
    for (const value of ["12", "12-0", "x-3", "12-3-4", "0-1"]) {
      expect(parseWeekId(value)).toBeNull();
    }
  });
});

describe("semesters", () => {
  const row = {
    semester_id: 1,
    semester_name: "Fall",
    academic_year: "2026/2027",
    starts_on: null,
    ends_on: null,
    week_count: null,
  };

  it("labels the period and uses the usual calendar when dates are missing", () => {
    expect(periodFromSemester(row)).toEqual({
      period: {
        id: "1",
        academicYear: "2026/2027",
        term: "fall",
        label: "Fall 2026/27",
        startsOn: "2026-10-01",
        endsOn: "2027-01-31",
        weekCount: 15,
      },
      weekCount: 15,
    });
    const spring = periodFromSemester({ ...row, semester_name: "Spring" });
    expect(spring?.period).toMatchObject({ label: "Spring 2026/27", startsOn: "2027-02-16" });
    expect(spring?.weekCount).toBe(14);
  });

  it("prefers the dates and week count stored in the row", () => {
    const mapped = periodFromSemester({
      ...row,
      starts_on: "2026-09-28",
      ends_on: "2027-01-22",
      week_count: 16,
    });
    expect(mapped?.period.startsOn).toBe("2026-09-28");
    expect(mapped?.period.endsOn).toBe("2027-01-22");
    expect(mapped?.weekCount).toBe(16);
  });

  it("skips rows it can't understand instead of guessing", () => {
    expect(periodFromSemester({ ...row, semester_name: "Winter" })).toBeNull();
    expect(periodFromSemester({ ...row, semester_name: null })).toBeNull();
    expect(periodFromSemester({ ...row, academic_year: "2026" })).toBeNull();
  });
});

describe("students", () => {
  it("splits a display name into first and last name and joins it back", () => {
    expect(splitDisplayName("  Test   Student Example ")).toEqual({
      firstName: "Test",
      lastName: "Student Example",
    });
    expect(splitDisplayName("Mononym")).toEqual({ firstName: "Mononym", lastName: "" });
    expect(joinName("Mononym", "")).toBe("Mononym");
    expect(joinName("Test", "Student Example")).toBe("Test Student Example");
  });

  it("derives a username from the email address", () => {
    expect(usernameFromEmail("test.student@student.ius.edu.ba")).toBe("test.student");
  });

  it("fails closed on unknown roles and statuses", () => {
    expect(parseRole("admin")).toBe("admin");
    expect(parseRole("superuser")).toBe("student");
    expect(parseStatus("active")).toBe("active");
    expect(parseStatus(null)).toBe("suspended");
  });

  it("recognizes which unique key a duplicate entry violated", () => {
    const error = {
      code: "ER_DUP_ENTRY",
      sqlMessage: "Duplicate entry 'a@student.ius.edu.ba' for key 'students.email'",
    };
    expect(duplicateKeyName(error)).toBe("email");
    expect(duplicateKeyName({ code: "ER_NO_REFERENCED_ROW_2", sqlMessage: "x" })).toBeNull();
    expect(duplicateKeyName(new Error("boom"))).toBeNull();
  });
});
