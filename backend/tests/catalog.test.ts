import { describe, expect, it } from "vitest";
import {
  getCourseContext,
  loadCatalog,
  periodFromSemester,
  periodStatus,
  type Period,
} from "../src/catalog.ts";
import { openDatabase } from "../src/database.ts";
import { demoSemesters, seedDemoData } from "../src/demo-seed.ts";
import { cleanFileName, contentDisposition, looksLikePdf } from "../src/files.ts";
import { checkNewNote, checkNoteDetails } from "../src/notes.ts";

function semester(name: string | null, year: string | null, extra: object = {}) {
  const row = {
    semester_id: 7,
    semester_name: name,
    academic_year: year,
    starts_on: null,
    ends_on: null,
    week_count: null,
  };
  return Object.assign(row, extra);
}

describe("semesters", () => {
  it("labels a semester and fills in the usual IUS dates when the row has none (D-31)", () => {
    expect(periodFromSemester(semester("Fall", "2026/2027"))).toEqual({
      id: 7,
      label: "Fall 2026/27",
      startsOn: "2026-10-01",
      endsOn: "2027-01-31",
      weekCount: 15,
    });
    expect(periodFromSemester(semester(" spring ", "2026 / 2027"))).toMatchObject({
      label: "Spring 2026/27",
      startsOn: "2027-02-16",
      endsOn: "2027-06-30",
      weekCount: 14,
    });
    expect(periodFromSemester(semester("Summer", "2026/2027"))).toMatchObject({ weekCount: 6 });
  });

  it("keeps the dates and week count the table has, within limits", () => {
    const row = semester("Fall", "2026/2027", {
      starts_on: "2026-09-28",
      ends_on: "2027-01-20",
      week_count: 99,
    });
    expect(periodFromSemester(row)).toMatchObject({
      startsOn: "2026-09-28",
      endsOn: "2027-01-20",
      weekCount: 30,
    });
  });

  it("skips rows it can't read instead of guessing", () => {
    expect(periodFromSemester(semester("Winter", "2026/2027"))).toBeNull();
    expect(periodFromSemester(semester("constructor", "2026/2027"))).toBeNull();
    expect(periodFromSemester(semester("Fall", "2026"))).toBeNull();
    expect(periodFromSemester(semester(null, null))).toBeNull();
  });

  it("knows whether a semester is past, current or upcoming", () => {
    const period: Period = {
      id: 1,
      label: "Fall 2026/27",
      startsOn: "2026-10-01",
      endsOn: "2027-01-31",
      weekCount: 15,
    };
    expect(periodStatus(period, "2026-09-30")).toBe("upcoming");
    expect(periodStatus(period, "2026-10-01")).toBe("current");
    expect(periodStatus(period, "2027-01-31")).toBe("current");
    expect(periodStatus(period, "2027-02-01")).toBe("past");
  });

  it("names the demo's semesters after the season of the day the seed runs", () => {
    const fall = demoSemesters(new Date("2026-11-10T10:00:00.000Z"));
    expect(fall[0]).toMatchObject({ name: "Fall", academicYear: "2026/2027" });
    expect(fall[1]).toMatchObject({ name: "Spring", academicYear: "2025/2026" });
    const spring = demoSemesters(new Date("2027-03-01T10:00:00.000Z"));
    expect(spring[0]).toMatchObject({ name: "Spring", academicYear: "2026/2027" });
    expect(spring[1]).toMatchObject({ name: "Fall", academicYear: "2026/2027" });
  });
});

describe("the semester a course page opens with", () => {
  const db = openDatabase(":memory:");
  seedDemoData(db, "student.example.edu", new Date("2026-11-10T10:00:00.000Z"));
  const catalog = loadCatalog(db);
  // Demo semesters: 1 runs 2026-10-11 to 2027-02-08, 2 ran 2026-04-24 to 2026-09-11.

  it("is the one running today", () => {
    const context = getCourseContext(catalog, 1, null, "2026-11-10");
    expect(context?.selected).toMatchObject({ id: 1, status: "current" });
    expect(context?.offerings.map((offering) => offering.id)).toEqual([1, 2]);
  });

  it("is the latest one that started when none is running", () => {
    expect(getCourseContext(catalog, 1, null, "2026-09-30")?.selected).toMatchObject({
      id: 2,
      status: "past",
    });
  });

  it("is the earliest upcoming one when none has started", () => {
    expect(getCourseContext(catalog, 1, null, "2026-01-01")?.selected).toMatchObject({
      id: 2,
      status: "upcoming",
    });
  });

  it("is the requested one, and only if it belongs to the course", () => {
    expect(getCourseContext(catalog, 1, 2, "2026-11-10")?.selected?.id).toBe(2);
    expect(getCourseContext(catalog, 1, 3, "2026-11-10")).toBeNull();
    expect(getCourseContext(catalog, 999, null, "2026-11-10")).toBeNull();
  });

  it("is none for a course without semesters", () => {
    expect(getCourseContext(catalog, 6, null, "2026-11-10")).toMatchObject({
      offerings: [],
      selected: null,
    });
  });
});

describe("note files", () => {
  it("recognizes PDFs by their content, not their name", () => {
    expect(looksLikePdf(Buffer.from("%PDF-1.7\n..."))).toBe(true);
    expect(looksLikePdf(Buffer.concat([Buffer.alloc(1024, 32), Buffer.from("%PDF-1.4")]))).toBe(
      true,
    );
    expect(looksLikePdf(Buffer.concat([Buffer.alloc(1025, 32), Buffer.from("%PDF-1.4")]))).toBe(
      false,
    );
    expect(looksLikePdf(Buffer.from("<html><script>"))).toBe(false);
    expect(looksLikePdf(Buffer.alloc(0))).toBe(false);
  });

  it("cleans the uploaded file name: no folders, odd characters or other extensions", () => {
    expect(cleanFileName("../../Lecture 1: intro.PDF")).toBe("Lecture 1 intro.pdf");
    expect(cleanFileName("C:\\Users\\x\\Sedmica 3 – čvorovi.pdf")).toBe("Sedmica 3 – čvorovi.pdf");
    expect(cleanFileName("...hidden")).toBe("hidden.pdf");
    expect(cleanFileName("a\u0000b\u001f<c>.pdf")).toBe("abc.pdf");
    expect(cleanFileName("")).toBe("notes.pdf");
    expect(cleanFileName(undefined)).toBe("notes.pdf");
    expect(cleanFileName("x".repeat(300) + ".pdf")).toBe("x".repeat(96) + ".pdf");
  });

  it("keeps the real file name for downloads, with a plain copy for old browsers", () => {
    expect(contentDisposition("Sedmica 3 (č).pdf", false)).toBe(
      "inline; filename=\"Sedmica 3 ___.pdf\"; filename*=UTF-8''Sedmica%203%20%28%C4%8D%29.pdf",
    );
    expect(contentDisposition("notes.pdf", true)).toMatch(/^attachment; /);
  });
});

describe("note input", () => {
  it("trims the title, joins spaces and turns an empty description into none", () => {
    expect(checkNoteDetails({ title: "  Week 3   summary ", description: "   " })).toEqual({
      values: { title: "Week 3 summary", description: null },
      errors: {},
    });
  });

  it("explains what is wrong with the title and description", () => {
    expect(checkNoteDetails({}).errors.title).toBe("Give your notes a title.");
    expect(checkNoteDetails({ title: "ab" }).errors.title).toBe("Use at least 3 characters.");
    expect(checkNoteDetails({ title: "x".repeat(121) }).errors.title).toBe(
      "Use at most 120 characters.",
    );
    expect(checkNoteDetails({ title: "Bad\u0007title" }).errors.title).toMatch(/aren't allowed/);
    expect(checkNoteDetails({ title: "Fine", description: "x".repeat(1001) }).errors).toEqual({
      description: "Use at most 1000 characters.",
    });
    expect(checkNoteDetails({ title: "Fine", description: "Line 1\nLine 2\tok" }).errors).toEqual(
      {},
    );
  });

  it("needs a week, an uploaded file and the rights confirmation for a new note", () => {
    expect(checkNewNote({ title: "Week 3 summary" }).errors).toEqual({
      weekNumber: "Choose a week.",
      file: "Choose a PDF file to upload.",
      confirmRights: "Confirm that you're allowed to share this file.",
    });
    expect(
      checkNewNote({
        title: "Week 3 summary",
        offeringId: "1",
        weekNumber: 3,
        uploadId: 4,
        confirmRights: "yes",
      }).errors,
    ).toEqual({ confirmRights: "Confirm that you're allowed to share this file." });
  });
});
