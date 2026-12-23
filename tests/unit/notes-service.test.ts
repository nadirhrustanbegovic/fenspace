import { describe, expect, it } from "vitest";
import { toViewer, type Viewer } from "@/domain/identity";
import { createSamplePdf } from "@/server/adapters/mock/sample-pdf";
import type { MockStore } from "@/server/adapters/mock";
import type { IncomingFile } from "@/server/services/notes-service";
import { setupServices } from "./helpers";

const CURRENT = "off_csx101_2026_27_fall";
const PAST = "off_csx101_2025_26_fall";

function viewer(store: MockStore, id: string): Viewer {
  const account = store.accounts.get(id);
  if (!account) throw new Error(`no account ${id}`);
  return toViewer(account);
}

function pdfUpload(
  bytes: Uint8Array = createSamplePdf("Upload", ["x"]),
  name = "my notes.pdf",
): IncomingFile {
  return { name, type: "application/pdf", size: bytes.length, read: async () => bytes };
}

const validUpload = {
  offeringId: CURRENT,
  weekNumber: "6",
  title: "Strings summary",
  description: "Slicing and formatting",
  confirmRights: "on",
};

describe("weekly overview", () => {
  it("features the top-ranked note of each week and counts every submission", async () => {
    const { services, store } = setupServices();
    const weeks = await services.notes.getWeeklyOverview(
      viewer(store, "usr_demo_student"),
      CURRENT,
    );
    if (!weeks) throw new Error("expected weeks");

    expect(weeks).toHaveLength(15);
    expect(weeks[0]).toMatchObject({ weekNumber: 1, submissionCount: 2 });
    expect(weeks[0]?.topNote?.id).toBe("note_c101_w1_a");
    // Week 2 is a 4-4 tie: the newer submission wins.
    expect(weeks[1]?.topNote?.id).toBe("note_c101_w2_b");
    expect(weeks[2]).toMatchObject({ submissionCount: 3, topic: "Control flow" });
    expect(weeks[2]?.topNote?.voteCount).toBe(7);
    expect(weeks[5]).toMatchObject({ submissionCount: 0, topNote: null });
  });

  it("keeps past semesters separate", async () => {
    const { services, store } = setupServices();
    const weeks = await services.notes.getWeeklyOverview(viewer(store, "usr_demo_student"), PAST);
    expect(weeks?.[0]?.topNote?.title).toBe("Intro lecture summary");
    expect(weeks?.[2]?.submissionCount).toBe(0);
  });

  it("never exposes author emails or storage keys", async () => {
    const { services, store } = setupServices();
    const weeks = await services.notes.getWeeklyOverview(
      viewer(store, "usr_demo_student"),
      CURRENT,
    );
    const serialized = JSON.stringify(weeks);
    expect(serialized).not.toContain("@student.ius.edu.ba");
    expect(serialized).not.toContain("storageKey");
    expect(serialized).not.toContain('"notes/');
  });
});

describe("voting", () => {
  it("is idempotent and safe under concurrent retries", async () => {
    const { services, store } = setupServices();
    const voter = viewer(store, "usr_demo_student");

    const first = await services.notes.setVote(voter, "note_c101_w3_b", true);
    expect(first).toEqual({ ok: true, value: { voteCount: 4, voted: true } });
    await Promise.all(
      Array.from({ length: 5 }, () => services.notes.setVote(voter, "note_c101_w3_b", true)),
    );
    expect(await services.notes.setVote(voter, "note_c101_w3_b", true)).toEqual({
      ok: true,
      value: { voteCount: 4, voted: true },
    });

    expect(await services.notes.setVote(voter, "note_c101_w3_b", false)).toEqual({
      ok: true,
      value: { voteCount: 3, voted: false },
    });
    expect(await services.notes.setVote(voter, "note_c101_w3_b", false)).toEqual({
      ok: true,
      value: { voteCount: 3, voted: false },
    });
  });

  it("re-ranks a week when votes change", async () => {
    const { services, store } = setupServices();
    const reader = viewer(store, "usr_demo_moderator");
    await services.notes.setVote(viewer(store, "usr_demo_business"), "note_c101_w2_a", true);
    const weeks = await services.notes.getWeeklyOverview(reader, CURRENT);
    expect(weeks?.[1]?.topNote).toMatchObject({ id: "note_c101_w2_a", voteCount: 5 });
  });

  it("does not let students vote for their own notes", async () => {
    const { services, store } = setupServices();
    expect(
      await services.notes.setVote(viewer(store, "usr_demo_student"), "note_c101_w2_a", true),
    ).toEqual({
      ok: false,
      error: "own_note",
    });
    const weeks = await services.notes.getWeeklyOverview(
      viewer(store, "usr_demo_student"),
      CURRENT,
    );
    const ownNote = (
      await services.notes.getWeekSubmissions(viewer(store, "usr_demo_student"), CURRENT, 2, "top")
    )?.notes.find((note) => note.id === "note_c101_w2_a");
    expect(ownNote).toMatchObject({ isOwn: true, canVote: false });
    expect(weeks).not.toBeNull();
  });

  it("rejects votes on unknown or removed notes", async () => {
    const { services, store } = setupServices();
    const voter = viewer(store, "usr_demo_business");
    expect(await services.notes.setVote(voter, "note_missing", true)).toEqual({
      ok: false,
      error: "not_found",
    });
    await services.notes.remove(viewer(store, "usr_sample_04"), "note_c101_w3_a");
    expect(await services.notes.setVote(voter, "note_c101_w3_a", true)).toEqual({
      ok: false,
      error: "not_found",
    });
  });
});

describe("week submissions", () => {
  it("sorts by votes or newest", async () => {
    const { services, store } = setupServices();
    const reader = viewer(store, "usr_demo_business");
    const top = await services.notes.getWeekSubmissions(reader, CURRENT, 3, "top");
    const newest = await services.notes.getWeekSubmissions(reader, CURRENT, 3, "new");
    expect(top?.notes.map((note) => note.voteCount)).toEqual([7, 3, 0]);
    expect(newest?.notes.map((note) => note.id)).toEqual([
      "note_c101_w3_c",
      "note_c101_w3_b",
      "note_c101_w3_a",
    ]);
    expect(await services.notes.getWeekSubmissions(reader, CURRENT, 99, "top")).toBeNull();
  });
});

describe("uploads", () => {
  it("stores a valid PDF under a server-generated key and lists it", async () => {
    const { services, store } = setupServices();
    const author = viewer(store, "usr_demo_business");
    const result = await services.notes.upload(
      author,
      validUpload,
      pdfUpload(undefined, "../../evil name.pdf"),
    );
    if (!result.ok) throw new Error(JSON.stringify(result.error));
    expect(result.value).toMatchObject({
      courseId: "crs_csx101",
      offeringId: CURRENT,
      weekNumber: 6,
    });

    const stored = store.notes.get(result.value.noteId);
    expect(stored?.file.storageKey).toMatch(/^notes\/[0-9a-f-]{36}\.pdf$/);
    expect(stored?.file.fileName).toBe("evil name.pdf");

    const week = await services.notes.getWeekSubmissions(author, CURRENT, 6, "top");
    expect(week?.notes[0]).toMatchObject({ title: "Strings summary", isOwn: true, voteCount: 0 });

    const file = await services.notes.getFile(
      viewer(store, "usr_demo_student"),
      result.value.noteId,
    );
    expect(file?.contentType).toBe("application/pdf");
    expect(file?.bytes.length).toBe(stored?.file.sizeBytes);
  });

  it("rejects files that only pretend to be PDFs", async () => {
    const { services, store } = setupServices();
    const fake = new TextEncoder().encode("<html><script>alert(1)</script></html>");
    const result = await services.notes.upload(
      viewer(store, "usr_demo_student"),
      validUpload,
      pdfUpload(fake, "fake.pdf"),
    );
    expect(result).toEqual({
      ok: false,
      error: {
        kind: "validation",
        fieldErrors: { file: ["This file doesn't look like a valid PDF."] },
      },
    });
    expect([...store.notes.values()].some((note) => note.title === "Strings summary")).toBe(false);
  });

  it("checks type, size, presence and the form fields", async () => {
    const { services, store } = setupServices();
    const author = viewer(store, "usr_demo_student");
    const errors = async (
      input: object,
      file: IncomingFile | null,
    ): Promise<Record<string, string[] | undefined> | null> => {
      const result = await services.notes.upload(author, input, file);
      if (result.ok) return null;
      if (result.error.kind !== "validation") throw new Error(result.error.kind);
      return result.error.fieldErrors;
    };

    expect((await errors(validUpload, null))?.file).toEqual(["Choose a PDF file to upload."]);
    expect(
      (
        await errors(validUpload, {
          ...pdfUpload(),
          name: "notes.docx",
          type: "application/msword",
        })
      )?.file,
    ).toEqual(["Only PDF files can be uploaded for now."]);
    expect((await errors(validUpload, { ...pdfUpload(), size: 21 * 1024 * 1024 }))?.file).toEqual([
      "The file is larger than 20.0 MB.",
    ]);
    expect(await errors({ ...validUpload, confirmRights: "" }, pdfUpload())).toHaveProperty(
      "confirmRights",
    );
    expect(await errors({ ...validUpload, weekNumber: "40" }, pdfUpload())).toEqual({
      weekNumber: ["Choose a week from the list."],
    });
    expect(await errors({ ...validUpload, offeringId: "off_missing" }, pdfUpload())).toEqual({
      weekNumber: ["Choose a week from the list."],
    });
  });

  it("rate-limits uploads per student", async () => {
    const { services, store } = setupServices();
    const author = viewer(store, "usr_demo_student");
    for (let index = 0; index < 10; index += 1) {
      expect((await services.notes.upload(author, validUpload, pdfUpload())).ok).toBe(true);
    }
    const limited = await services.notes.upload(author, validUpload, pdfUpload());
    expect(limited.ok).toBe(false);
    if (!limited.ok) expect(limited.error.kind).toBe("rate_limited");
  });
});

describe("editing and removing", () => {
  it("lets authors edit only their own notes", async () => {
    const { services, store } = setupServices();
    const details = { title: "Variables and types, updated", description: "" };
    expect(
      (
        await services.notes.updateDetails(
          viewer(store, "usr_demo_student"),
          "note_c101_w2_a",
          details,
        )
      ).ok,
    ).toBe(true);
    expect(store.notes.get("note_c101_w2_a")).toMatchObject({
      title: "Variables and types, updated",
      description: null,
    });

    expect(
      await services.notes.updateDetails(
        viewer(store, "usr_demo_student"),
        "note_c101_w2_b",
        details,
      ),
    ).toEqual({
      ok: false,
      error: { kind: "forbidden" },
    });
    // Moderators can't edit students' notes either (they can hide them, in milestone 4).
    expect(
      (
        await services.notes.updateDetails(
          viewer(store, "usr_demo_admin"),
          "note_c101_w2_a",
          details,
        )
      ).ok,
    ).toBe(false);
  });

  it("removes the note from rankings and deletes its file", async () => {
    const { services, store } = setupServices();
    const reader = viewer(store, "usr_demo_business");
    const result = await services.notes.remove(viewer(store, "usr_sample_04"), "note_c101_w3_a");
    expect(result).toEqual({
      ok: true,
      value: { courseId: "crs_csx101", offeringId: CURRENT, weekNumber: 3 },
    });

    const weeks = await services.notes.getWeeklyOverview(reader, CURRENT);
    expect(weeks?.[2]).toMatchObject({ submissionCount: 2 });
    expect(weeks?.[2]?.topNote?.id).toBe("note_c101_w3_b");
    expect(await services.notes.getFile(reader, "note_c101_w3_a")).toBeNull();
    expect(store.files.has("notes/note_c101_w3_a.pdf")).toBe(false);
  });

  it("does not let students remove other students' notes", async () => {
    const { services, store } = setupServices();
    expect(
      await services.notes.remove(viewer(store, "usr_demo_student"), "note_c101_w3_a"),
    ).toEqual({
      ok: false,
      error: "forbidden",
    });
    expect(store.notes.get("note_c101_w3_a")?.visibility).toBe("visible");
  });
});

describe("courses", () => {
  it("lists the directory with note counts and filters", async () => {
    const { services, store } = setupServices();
    const reader = viewer(store, "usr_demo_student");
    const all = await services.courses.listDirectory(reader);
    expect(all.find((course) => course.code === "CSX 101")).toMatchObject({
      noteCount: 12,
      latestPeriodLabel: "Fall 2026/27",
    });
    expect(
      (await services.courses.listDirectory(reader, { search: "calculus" })).map(
        (course) => course.code,
      ),
    ).toEqual(["MTX 101"]);
  });

  it("lists the courses the viewer follows for Home, by code (D-40)", async () => {
    const { services, store } = setupServices();
    const student = viewer(store, "usr_demo_student");
    const mine = await services.courses.listViewerCourses(student);
    expect(mine.programId).toBe(student.programId);
    expect(mine.courses.map((course) => course.code)).toEqual([
      "CSX 101",
      "EEX 201",
      "MTX 101",
      "PHX 101",
    ]);
    expect(mine.courses.every((course) => course.following)).toBe(true);

    await services.courses.setFollow(student, "crs_mtx101", false);
    await services.courses.setFollow(student, "crs_csx305", true);
    await services.courses.setFollow(student, "crs_csx305", true); // idempotent
    const after = await services.courses.listViewerCourses(student);
    expect(after.courses.map((course) => course.code)).toEqual([
      "CSX 101",
      "CSX 305",
      "EEX 201",
      "PHX 101",
    ]);

    const directory = await services.courses.listDirectory(student, { search: "CSX 305" });
    expect(directory[0]?.following).toBe(true);
    expect(await services.courses.setFollow(student, "crs_missing", true)).toEqual({
      ok: false,
      error: "not_found",
    });

    const newcomer = await services.courses.listViewerCourses(viewer(store, "usr_sample_02"));
    expect(newcomer.courses).toEqual([]);
  });

  it("selects the current semester by default and honors a requested one", async () => {
    const { services, store } = setupServices();
    const reader = viewer(store, "usr_demo_student");
    const defaults = await services.courses.getCourseContext(reader, "crs_csx101");
    expect(defaults?.selected).toMatchObject({
      id: CURRENT,
      status: "current",
      instructorNames: ["Dr. Ada Example", "Prof. Alan Sample"],
    });
    expect(
      (await services.courses.getCourseContext(reader, "crs_csx101", PAST))?.selected,
    ).toMatchObject({
      id: PAST,
      status: "past",
    });
    // An offering from another course is ignored.
    expect(
      (await services.courses.getCourseContext(reader, "crs_csx101", "off_mtx101_2026_27_fall"))
        ?.selected?.id,
    ).toBe(CURRENT);
    expect(await services.courses.getCourseContext(reader, "crs_missing")).toBeNull();
  });
});
