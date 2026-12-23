import { describe, expect, it } from "vitest";
import { periodStatus, pickDefaultOffering, type AcademicPeriod } from "@/domain/catalog";
import {
  asciiFileName,
  claimsToBePdf,
  formatFileSize,
  looksLikePdf,
  sanitizeFileName,
} from "@/domain/files";
import { noteUploadSchema } from "@/domain/notes";
import { compareByVotes, parseSortOrder, sortItems } from "@/domain/ranking";
import { createSamplePdf } from "@/server/adapters/mock/sample-pdf";

const encode = (text: string) => new TextEncoder().encode(text);

describe("ranking", () => {
  const at = (iso: string) => new Date(iso);
  const items = [
    { id: "b", voteCount: 3, createdAt: at("2026-10-01T10:00:00Z") },
    { id: "a", voteCount: 3, createdAt: at("2026-10-01T10:00:00Z") },
    { id: "c", voteCount: 3, createdAt: at("2026-10-02T10:00:00Z") },
    { id: "d", voteCount: 9, createdAt: at("2026-09-01T10:00:00Z") },
    { id: "e", voteCount: 0, createdAt: at("2026-11-01T10:00:00Z") },
  ];

  it("orders by votes, then newest, then ID", () => {
    expect(sortItems(items, "top").map((item) => item.id)).toEqual(["d", "c", "a", "b", "e"]);
  });

  it("orders newest first when asked", () => {
    expect(sortItems(items, "new").map((item) => item.id)).toEqual(["e", "c", "a", "b", "d"]);
  });

  it("is deterministic regardless of input order", () => {
    const shuffled = [...items].reverse();
    expect(sortItems(shuffled, "top")).toEqual(sortItems(items, "top"));
    expect(compareByVotes(items[0]!, items[0]!)).toBe(0);
  });

  it("defaults unknown sort values to top", () => {
    expect(parseSortOrder("new")).toBe("new");
    expect(parseSortOrder("drop table")).toBe("top");
    expect(parseSortOrder(undefined)).toBe("top");
  });
});

describe("PDF checks", () => {
  it("recognizes real PDF content, not just the extension", () => {
    expect(looksLikePdf(createSamplePdf("Test", ["line"]))).toBe(true);
    expect(looksLikePdf(encode("junk before %PDF-1.7 header"))).toBe(true);
    expect(looksLikePdf(encode("<html><script>alert(1)</script></html>"))).toBe(false);
    expect(looksLikePdf(new Uint8Array())).toBe(false);
  });

  it("accepts the PDF type or extension as a claim", () => {
    expect(claimsToBePdf("notes.PDF", "")).toBe(true);
    expect(claimsToBePdf("notes", "application/pdf")).toBe(true);
    expect(claimsToBePdf("notes.docx", "application/msword")).toBe(false);
  });

  it("sanitizes file names", () => {
    expect(sanitizeFileName("../../etc/passwd")).toBe("passwd.pdf");
    expect(sanitizeFileName("C:\\Users\\me\\Week 3 notes.PDF")).toBe("Week 3 notes.pdf");
    expect(sanitizeFileName('<b>"bold"?*.pdf')).toBe("bbold.pdf");
    expect(sanitizeFileName("...hidden.pdf")).toBe("hidden.pdf");
    expect(sanitizeFileName("", "Fallback title")).toBe("Fallback title.pdf");
    expect(sanitizeFileName(`${"x".repeat(300)}.pdf`)).toHaveLength(100);
    expect(sanitizeFileName("Bilješke\u0000\u0007 čas.pdf")).toBe("Bilješke čas.pdf");
  });

  it("makes ASCII fallbacks for downloads", () => {
    expect(asciiFileName("Bilješke čas đ.pdf")).toBe("Biljeske cas d.pdf");
    expect(asciiFileName('a"b;c.pdf')).toBe("a_b_c.pdf");
  });

  it("formats sizes", () => {
    expect(formatFileSize(512)).toBe("512 B");
    expect(formatFileSize(2048)).toBe("2 KB");
    expect(formatFileSize(20 * 1024 * 1024)).toBe("20.0 MB");
  });
});

describe("upload schema", () => {
  const valid = {
    offeringId: "off_1",
    weekNumber: "3",
    title: "  Lecture   summary ",
    description: "",
    confirmRights: "on",
  };

  it("normalizes valid input", () => {
    expect(noteUploadSchema.parse(valid)).toEqual({
      offeringId: "off_1",
      weekNumber: 3,
      title: "Lecture summary",
      description: null,
      confirmRights: "on",
    });
  });

  it("requires a title, a week and the sharing confirmation", () => {
    expect(noteUploadSchema.safeParse({ ...valid, title: "ab" }).success).toBe(false);
    expect(noteUploadSchema.safeParse({ ...valid, weekNumber: "0" }).success).toBe(false);
    expect(noteUploadSchema.safeParse({ ...valid, confirmRights: "" }).success).toBe(false);
    expect(noteUploadSchema.safeParse({ ...valid, title: "Bad\u0000title" }).success).toBe(false);
  });
});

describe("semesters", () => {
  const period = (id: string, startsOn: string, endsOn: string): AcademicPeriod => ({
    id,
    weekCount: 15,
    academicYear: "x",
    term: "fall",
    label: id,
    startsOn,
    endsOn,
  });
  const periods = new Map(
    [
      period("old", "2025-10-01", "2026-01-31"),
      period("spring", "2026-02-16", "2026-06-30"),
      period("now", "2026-10-01", "2027-01-31"),
      period("next", "2027-02-15", "2027-06-30"),
    ].map((item) => [item.id, item]),
  );

  it("classifies periods relative to today", () => {
    expect(periodStatus(periods.get("now")!, "2026-11-29")).toBe("current");
    expect(periodStatus(periods.get("old")!, "2026-11-29")).toBe("past");
    expect(periodStatus(periods.get("next")!, "2026-11-29")).toBe("upcoming");
  });

  it("defaults to the running semester, else the latest started, else the next one", () => {
    const offerings = [{ periodId: "old" }, { periodId: "now" }, { periodId: "spring" }];
    expect(pickDefaultOffering(offerings, periods, "2026-11-29")?.periodId).toBe("now");
    expect(pickDefaultOffering(offerings, periods, "2026-08-01")?.periodId).toBe("spring");
    expect(pickDefaultOffering([{ periodId: "next" }], periods, "2026-11-29")?.periodId).toBe(
      "next",
    );
    expect(pickDefaultOffering([], periods, "2026-11-29")).toBeNull();
  });
});
