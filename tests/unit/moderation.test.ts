import { describe, expect, it } from "vitest";
import { toViewer, type Viewer } from "@/domain/identity";
import type { MockStore } from "@/server/adapters/mock";
import { setupServices } from "./helpers";

function viewer(store: MockStore, id: string): Viewer {
  const account = store.accounts.get(id);
  if (!account) throw new Error(`no account ${id}`);
  return toViewer(account);
}

const REASON = { note: "Shares graded lab solutions." };

describe("reports (D-41)", () => {
  it("lets a student report content once, but not their own or hidden content", async () => {
    const { services, store } = setupServices();
    const student = viewer(store, "usr_demo_student");
    const report = (type: "note" | "question" | "answer" | "reply", id: string, input: unknown) =>
      services.moderation.report(student, type, id, input);

    expect(
      await report("question", "q_c101_recursion", { reason: "inaccurate", details: "" }),
    ).toEqual({
      ok: true,
      value: { alreadyReported: false },
    });
    expect(await report("question", "q_c101_recursion", { reason: "other", details: "" })).toEqual({
      ok: true,
      value: { alreadyReported: true },
    });
    expect(await report("question", "q_c101_lab4", { reason: "other", details: "" })).toMatchObject(
      {
        ok: false,
        error: { kind: "own_content" },
      },
    );
    expect(
      await report("note", "note_c101_w6_hidden", { reason: "other", details: "" }),
    ).toMatchObject({
      ok: false,
      error: { kind: "not_found" },
    });
    expect(
      await report("answer", "a_c101_midterm_3", { reason: "nonsense", details: "" }),
    ).toMatchObject({
      ok: false,
      error: { kind: "validation" },
    });
    expect(
      await report("answer", "a_c101_midterm_3", { reason: "other", details: "x".repeat(501) }),
    ).toMatchObject({ ok: false, error: { kind: "validation" } });

    // Nothing is hidden automatically, however many reports come in.
    expect(store.questions.get("q_c101_recursion")?.visibility).toBe("visible");
    expect(await services.moderation.getQueue(student)).toBeNull();
    expect(await services.moderation.countOpenReports(student)).toBeNull();
  });

  it("limits how many reports a student can send in an hour", async () => {
    const { services, store, advance } = setupServices();
    const student = viewer(store, "usr_demo_business");
    const answers = [...store.answers.values()]
      .filter((answer) => answer.visibility === "visible" && answer.authorId !== student.id)
      .filter((answer) => store.questions.get(answer.questionId)?.visibility === "visible")
      .slice(0, 11);
    expect(answers).toHaveLength(11);

    for (const answer of answers.slice(0, 10)) {
      const result = await services.moderation.report(student, "answer", answer.id, {
        reason: "inaccurate",
        details: "",
      });
      expect(result.ok).toBe(true);
    }
    expect(
      await services.moderation.report(student, "answer", answers[10]!.id, {
        reason: "other",
        details: "",
      }),
    ).toMatchObject({ ok: false, error: { kind: "rate_limited" } });
    advance(61 * 60 * 1000);
    expect(
      (
        await services.moderation.report(student, "answer", answers[10]!.id, {
          reason: "other",
          details: "",
        })
      ).ok,
    ).toBe(true);
  });
});

describe("moderation queue", () => {
  it("groups open reports by item and never shows who reported", async () => {
    const { services, store } = setupServices();
    const moderator = viewer(store, "usr_demo_moderator");
    await services.moderation.report(
      viewer(store, "usr_demo_student"),
      "answer",
      "a_c101_midterm_3",
      {
        reason: "inaccurate",
        details: "The midterm is not handwritten any more.",
      },
    );

    const queue = await services.moderation.getQueue(moderator);
    expect(queue?.openReportCount).toBe(3);
    const answerItem = queue?.open.find((item) => item.preview.targetId === "a_c101_midterm_3");
    expect(answerItem?.reports).toHaveLength(2);
    expect(answerItem?.preview).toMatchObject({
      typeLabel: "Answer",
      courseCode: "CSX 101",
      authorName: "Adi Example",
      visibility: "visible",
    });
    expect(queue?.hidden.map((item) => item.preview.targetId)).toContain("note_c101_w6_hidden");
    expect(queue?.hidden[0]?.reason).toBeTruthy();
    // Moderators can open a hidden note's file to review it (D-18).
    expect(queue?.hidden[0]?.preview.fileUrl).toContain("/api/notes/note_c101_w6_hidden/file");

    const json = JSON.stringify(queue);
    expect(json).not.toContain("usr_demo_student");
    expect(json).not.toContain("Demo Student");
    expect(json).not.toContain("reporterId");
    expect(await services.moderation.countOpenReports(moderator)).toBe(3);
  });

  it("hides content with a reason, resolves its reports and can restore it", async () => {
    const { services, store } = setupServices();
    const moderator = viewer(store, "usr_demo_moderator");
    const student = viewer(store, "usr_demo_student");

    expect(
      await services.moderation.hide(moderator, "answer", "a_c101_midterm_3", { note: "" }),
    ).toMatchObject({ ok: false, error: { kind: "validation" } });
    expect(
      await services.moderation.hide(student, "answer", "a_c101_midterm_3", REASON),
    ).toMatchObject({ ok: false, error: { kind: "forbidden" } });

    expect(
      (await services.moderation.hide(moderator, "answer", "a_c101_midterm_3", REASON)).ok,
    ).toBe(true);
    expect(store.answers.get("a_c101_midterm_3")?.visibility).toBe("hidden");
    const thread = await services.qa.getThread(student, "q_c101_faq_midterm");
    expect(thread?.answers.map((answer) => answer.id)).not.toContain("a_c101_midterm_3");

    const queue = await services.moderation.getQueue(moderator);
    expect(queue?.open.map((item) => item.preview.targetId)).not.toContain("a_c101_midterm_3");
    expect(queue?.closed.find((report) => report.id === "rep_seed_answer")).toMatchObject({
      status: "resolved",
      resolvedByName: "Demo Moderator",
    });
    expect(store.audit.at(-1)).toMatchObject({
      actorId: moderator.id,
      action: "content.hide",
      targetType: "answer",
      targetId: "a_c101_midterm_3",
      reason: REASON.note,
    });

    // The author sees why on their own profile; nobody else sees the hidden answer.
    const author = viewer(store, "usr_sample_08");
    const own = await services.profiles.getOwnProfile(author);
    expect(own?.answers.find((item) => item.id === "a_c101_midterm_3")).toMatchObject({
      hidden: true,
      hiddenReason: REASON.note,
    });
    const shown = await services.profiles.getPublicProfile(student, author.publicId);
    expect(shown?.answers.map((item) => item.id)).not.toContain("a_c101_midterm_3");

    expect(
      (
        await services.moderation.restore(moderator, "answer", "a_c101_midterm_3", {
          note: "Checked, fine.",
        })
      ).ok,
    ).toBe(true);
    expect(store.answers.get("a_c101_midterm_3")?.visibility).toBe("visible");
    expect(
      await services.moderation.restore(moderator, "answer", "a_c101_midterm_3", REASON),
    ).toMatchObject({ ok: false, error: { kind: "not_found" } });
  });

  it("dismisses reports without changing the content", async () => {
    const { services, store } = setupServices();
    const moderator = viewer(store, "usr_demo_moderator");
    expect(
      (
        await services.moderation.dismiss(moderator, "reply", "r_c101_python_2_2", {
          note: "Not a problem.",
        })
      ).ok,
    ).toBe(true);
    expect(store.replies.get("r_c101_python_2_2")?.visibility).toBe("visible");
    expect(store.reports.get("rep_seed_reply")?.status).toBe("dismissed");
    expect(
      await services.moderation.dismiss(moderator, "reply", "r_c101_python_2_2", REASON),
    ).toMatchObject({ ok: false, error: { kind: "not_found" } });
    expect(store.audit.at(-1)).toMatchObject({
      action: "reports.dismiss",
      details: { reports: 1 },
    });
  });

  it("locks a discussion: no new answers or replies, but reading and voting still work", async () => {
    const { services, store } = setupServices();
    const moderator = viewer(store, "usr_demo_moderator");
    const student = viewer(store, "usr_demo_student");
    expect(
      await services.moderation.setLocked(student, "q_c101_python", true, REASON),
    ).toMatchObject({ ok: false, error: { kind: "forbidden" } });
    expect(
      (
        await services.moderation.setLocked(moderator, "q_c101_python", true, {
          note: "Resolved, closing.",
        })
      ).ok,
    ).toBe(true);

    const thread = await services.qa.getThread(student, "q_c101_python");
    expect(thread?.question.locked).toBe(true);
    expect(thread?.question.canAnswer).toBe(false);
    expect(
      await services.qa.answer(student, "q_c101_python", {
        body: "Python 3.12 works fine for me.",
        offeringId: "",
      }),
    ).toMatchObject({ ok: false, error: { kind: "locked" } });
    expect(
      await services.qa.reply(student, "a_c101_python_1", { body: "Thanks for this!" }),
    ).toMatchObject({ ok: false, error: { kind: "locked" } });
    expect((await services.qa.setVote(student, "answer", "a_c101_python_1", true)).ok).toBe(true);

    expect(
      (
        await services.moderation.setLocked(moderator, "q_c101_python", false, {
          note: "Reopened.",
        })
      ).ok,
    ).toBe(true);
    expect(
      (
        await services.qa.answer(student, "q_c101_python", {
          body: "Python 3.12 works fine for me.",
          offeringId: "",
        })
      ).ok,
    ).toBe(true);
    expect(store.audit.slice(-2).map((entry) => entry.action)).toEqual([
      "question.lock",
      "question.unlock",
    ]);
  });
});
