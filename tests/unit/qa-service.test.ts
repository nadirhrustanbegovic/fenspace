import { describe, expect, it } from "vitest";
import { toViewer, type Viewer } from "@/domain/identity";
import { parseDiscussionSort, parsePage, parseQaTab } from "@/domain/qa";
import type { MockStore } from "@/server/adapters/mock";
import { setupServices } from "./helpers";

const COURSE = "crs_csx101";

function viewer(store: MockStore, id: string): Viewer {
  const account = store.accounts.get(id);
  if (!account) throw new Error(`no account ${id}`);
  return toViewer(account);
}

const question = {
  title: "How long does the final project take?",
  body: "Roughly how many hours per week?",
  offeringId: "off_csx101_2026_27_fall",
};

describe("FAQ", () => {
  it("lists curated questions with the most upvoted answer first", async () => {
    const { services, store } = setupServices();
    const faq = await services.qa.getFaq(viewer(store, "usr_demo_student"), COURSE);
    if (!faq) throw new Error("expected FAQ");

    const midterm = faq.find((item) => item.id === "q_c101_faq_midterm");
    expect(midterm?.answers.map((answer) => answer.voteCount)).toEqual([5, 2, 0]);
    expect(midterm?.answers[0]).toMatchObject({
      isTopVoted: true,
      periodLabel: "Fall 2025/26",
      isAccepted: false,
    });
    expect(faq.find((item) => item.id === "q_c101_faq_attendance")?.answers).toEqual([]);
    expect(faq.find((item) => item.id === "q_c101_faq_setup")?.askedByName).toBe("Kenan Mock");
  });

  it("only lets moderators create FAQ entries", async () => {
    const { services, store } = setupServices();
    const input = { title: "Are calculators allowed in exams?", body: "" };
    expect(await services.qa.createFaq(viewer(store, "usr_demo_student"), COURSE, input)).toEqual({
      ok: false,
      error: { kind: "forbidden" },
    });
    const created = await services.qa.createFaq(viewer(store, "usr_demo_moderator"), COURSE, input);
    expect(created.ok).toBe(true);
    const faq = await services.qa.getFaq(viewer(store, "usr_demo_student"), COURSE);
    expect(faq?.at(-1)?.title).toBe("Are calculators allowed in exams?");
  });

  it("tags FAQ answers with a semester of the same course only", async () => {
    const { services, store } = setupServices();
    const student = viewer(store, "usr_demo_business");
    const body = "Go to every lab: attendance is checked there.";
    expect(
      (
        await services.qa.answer(student, "q_c101_faq_attendance", {
          body,
          offeringId: "off_mtx101_2026_27_fall",
        })
      ).ok,
    ).toBe(false);
    const result = await services.qa.answer(student, "q_c101_faq_attendance", {
      body,
      offeringId: "off_csx101_2026_27_fall",
    });
    expect(result.ok).toBe(true);
    const faq = await services.qa.getFaq(student, COURSE);
    expect(faq?.find((item) => item.id === "q_c101_faq_attendance")?.answers[0]).toMatchObject({
      body,
      periodLabel: "Fall 2026/27",
      isOwn: true,
      canVote: false,
    });
  });
});

describe("discussion list", () => {
  it("sorts by latest, popular and unanswered", async () => {
    const { services, store } = setupServices();
    const reader = viewer(store, "usr_demo_business");
    const ids = async (sort: "latest" | "popular" | "unanswered") =>
      (await services.qa.listDiscussion(reader, COURSE, sort, 1))?.items.map((item) => item.id);

    expect(await ids("latest")).toEqual([
      "q_c101_lab4",
      "q_c101_recursion",
      "q_c101_videos",
      "q_c101_python",
    ]);
    expect(await ids("popular")).toEqual([
      "q_c101_recursion",
      "q_c101_python",
      "q_c101_videos",
      "q_c101_lab4",
    ]);
    expect(await ids("unanswered")).toEqual(["q_c101_lab4"]);

    const python = (await services.qa.listDiscussion(reader, COURSE, "latest", 1))?.items.find(
      (item) => item.id === "q_c101_python",
    );
    expect(python).toMatchObject({ answerCount: 2, resolved: true, voteCount: 3 });
  });

  it("paginates ten questions per page", async () => {
    const { services, store } = setupServices();
    const asker = viewer(store, "usr_demo_business");
    for (let index = 0; index < 8; index += 1) {
      await services.qa.askQuestion(asker, COURSE, {
        ...question,
        title: `Practice question number ${index}`,
      });
    }
    const first = await services.qa.listDiscussion(asker, COURSE, "latest", 1);
    const second = await services.qa.listDiscussion(asker, COURSE, "latest", 2);
    expect(first).toMatchObject({ total: 12, pageCount: 2, page: 1 });
    expect(first?.items).toHaveLength(10);
    expect(second?.items).toHaveLength(2);
    expect((await services.qa.listDiscussion(asker, COURSE, "latest", 99))?.page).toBe(2);
  });
});

describe("threads", () => {
  it("shows the accepted answer first and marks the top-voted one separately", async () => {
    const { services, store } = setupServices();
    const thread = await services.qa.getThread(viewer(store, "usr_demo_business"), "q_c101_python");
    if (!thread) throw new Error("expected thread");
    expect(thread.question).toMatchObject({ resolved: true, answerCount: 2, voteCount: 3 });
    expect(
      thread.answers.map((answer) => [answer.id, answer.isAccepted, answer.isTopVoted]),
    ).toEqual([
      ["a_c101_python_1", true, false],
      ["a_c101_python_2", false, true],
    ]);
    expect(thread.answers[1]?.replies.map((reply) => reply.body)).toEqual([
      "Thanks, that was exactly my problem!",
      "Same here. Reinstalling with that option fixed it.",
    ]);
  });

  it("lets only the asker accept answers", async () => {
    const { services, store } = setupServices();
    const asker = viewer(store, "usr_demo_student");
    const answerer = viewer(store, "usr_demo_business");
    const answered = await services.qa.answer(answerer, "q_c101_lab4", {
      body: "Yes, it was moved to Friday. Check the course announcements.",
      offeringId: "",
    });
    if (!answered.ok) throw new Error("expected answer");

    expect(
      await services.qa.setAcceptedAnswer(answerer, "q_c101_lab4", answered.value.answerId),
    ).toEqual({ ok: false, error: { kind: "forbidden" } });
    expect(
      (await services.qa.setAcceptedAnswer(asker, "q_c101_lab4", answered.value.answerId)).ok,
    ).toBe(true);
    expect((await services.qa.getThread(asker, "q_c101_lab4"))?.question.resolved).toBe(true);

    // Answers from another question can't be accepted.
    expect(await services.qa.setAcceptedAnswer(asker, "q_c101_lab4", "a_c101_python_2")).toEqual({
      ok: false,
      error: { kind: "not_found" },
    });
    expect((await services.qa.setAcceptedAnswer(asker, "q_c101_lab4", null)).ok).toBe(true);
    expect((await services.qa.getThread(asker, "q_c101_lab4"))?.question.resolved).toBe(false);
  });

  it("keeps replies of a removed answer under a placeholder and clears acceptance", async () => {
    const { services, store } = setupServices();
    const author = viewer(store, "usr_sample_03");
    expect((await services.qa.removeAnswer(author, "a_c101_python_2")).ok).toBe(true);
    let thread = await services.qa.getThread(viewer(store, "usr_demo_business"), "q_c101_python");
    const placeholder = thread?.answers.find((answer) => answer.id === "a_c101_python_2");
    expect(placeholder).toMatchObject({
      removed: true,
      body: null,
      authorName: null,
      canReply: false,
    });
    expect(placeholder?.replies).toHaveLength(2);
    expect(thread?.question.answerCount).toBe(1);

    // Removing the accepted answer un-resolves the question.
    expect(
      (await services.qa.removeAnswer(viewer(store, "usr_sample_01"), "a_c101_python_1")).ok,
    ).toBe(true);
    thread = await services.qa.getThread(viewer(store, "usr_demo_business"), "q_c101_python");
    expect(thread?.question.resolved).toBe(false);
    expect(store.questions.get("q_c101_python")?.acceptedAnswerId).toBeNull();
    // An answer without replies disappears entirely.
    expect(thread?.answers.some((answer) => answer.id === "a_c101_python_1")).toBe(false);
  });

  it("enforces ownership for edits and removals", async () => {
    const { services, store } = setupServices();
    const stranger = viewer(store, "usr_demo_business");
    const edit = { body: "Edited by someone else entirely." };
    expect(await services.qa.updateAnswer(stranger, "a_c101_python_1", edit)).toEqual({
      ok: false,
      error: { kind: "forbidden" },
    });
    expect(await services.qa.removeReply(stranger, "r_c101_python_2_1")).toEqual({
      ok: false,
      error: { kind: "forbidden" },
    });
    expect(
      await services.qa.updateQuestion(stranger, "q_c101_python", {
        title: "Hijacked question title",
        body: "",
      }),
    ).toEqual({ ok: false, error: { kind: "forbidden" } });
    expect(
      (
        await services.qa.updateReply(viewer(store, "usr_sample_02"), "r_c101_python_2_1", {
          body: "Thanks a lot!",
        })
      ).ok,
    ).toBe(true);
    // FAQ entries are edited by moderators, not by students.
    expect(
      (
        await services.qa.updateQuestion(stranger, "q_c101_faq_final", {
          title: "Is the final exam cumulative?",
          body: "",
        })
      ).ok,
    ).toBe(false);
    expect(
      (
        await services.qa.updateQuestion(viewer(store, "usr_demo_moderator"), "q_c101_faq_final", {
          title: "Is the final exam cumulative?",
          body: "Covers both halves?",
        })
      ).ok,
    ).toBe(true);
  });

  it("removes a student's own question from the discussion", async () => {
    const { services, store } = setupServices();
    const asker = viewer(store, "usr_demo_student");
    expect(
      await services.qa.removeQuestion(viewer(store, "usr_demo_business"), "q_c101_lab4"),
    ).toEqual({
      ok: false,
      error: { kind: "forbidden" },
    });
    expect(await services.qa.removeQuestion(asker, "q_c101_lab4")).toEqual({
      ok: true,
      value: { courseId: COURSE },
    });
    expect(await services.qa.getThread(asker, "q_c101_lab4")).toBeNull();
  });
});

describe("promotion to FAQ", () => {
  it("moves the question with its author and answers, for moderators only", async () => {
    const { services, store } = setupServices();
    const student = viewer(store, "usr_demo_business");
    expect(await services.qa.promoteToFaq(student, "q_c101_recursion")).toEqual({
      ok: false,
      error: { kind: "forbidden" },
    });
    expect(
      (await services.qa.promoteToFaq(viewer(store, "usr_demo_moderator"), "q_c101_recursion")).ok,
    ).toBe(true);

    const discussion = await services.qa.listDiscussion(student, COURSE, "latest", 1);
    expect(discussion?.items.some((item) => item.id === "q_c101_recursion")).toBe(false);
    const entry = (await services.qa.getFaq(student, COURSE))?.find(
      (item) => item.id === "q_c101_recursion",
    );
    expect(entry).toMatchObject({ askedByName: "Sara Fictional" });
    expect(entry?.answers.map((answer) => answer.id)).toEqual(["a_c101_recursion_1"]);
    expect(store.questions.size).toBe(setupServices().store.questions.size);
  });
});

describe("asking, answering and replying", () => {
  it("validates input and creates content in the right place", async () => {
    const { services, store } = setupServices();
    const student = viewer(store, "usr_demo_business");
    const short = await services.qa.askQuestion(student, COURSE, { ...question, title: "Help?" });
    expect(short.ok).toBe(false);
    if (!short.ok && short.error.kind === "validation")
      expect(short.error.fieldErrors.title).toBeDefined();
    expect(
      (
        await services.qa.askQuestion(student, COURSE, {
          ...question,
          offeringId: "off_mtx101_2026_27_fall",
        })
      ).ok,
    ).toBe(false);

    const asked = await services.qa.askQuestion(student, COURSE, question);
    if (!asked.ok) throw new Error("expected question");
    const responder = viewer(store, "usr_demo_student");
    const answered = await services.qa.answer(responder, asked.value.questionId, {
      body: "About five hours a week if you start early.",
      offeringId: "",
    });
    if (!answered.ok) throw new Error("expected answer");
    expect(
      (await services.qa.reply(student, answered.value.answerId, { body: "Thanks!" })).ok,
    ).toBe(true);
    expect((await services.qa.reply(student, answered.value.answerId, { body: "" })).ok).toBe(
      false,
    );

    const thread = await services.qa.getThread(student, asked.value.questionId);
    expect(thread?.question).toMatchObject({
      title: question.title,
      periodLabel: "Fall 2026/27",
      isOwn: true,
      canAcceptAnswers: true,
      canVote: false,
      canPromote: false,
    });
    expect(thread?.answers[0]?.replies[0]).toMatchObject({ body: "Thanks!", isOwn: true });
  });

  it("rate-limits posting", async () => {
    const { services, store } = setupServices();
    const student = viewer(store, "usr_demo_business");
    for (let index = 0; index < 30; index += 1) {
      expect(
        (await services.qa.reply(student, "a_c101_python_1", { body: `Reply ${index}` })).ok,
      ).toBe(true);
    }
    const limited = await services.qa.reply(student, "a_c101_python_1", { body: "One more" });
    expect(limited.ok).toBe(false);
    if (!limited.ok) expect(limited.error.kind).toBe("rate_limited");
  });
});

describe("votes on Q&A content", () => {
  it("counts once, toggles off, and refuses self-votes and FAQ questions", async () => {
    const { services, store } = setupServices();
    const voter = viewer(store, "usr_demo_student");
    await Promise.all(
      Array.from({ length: 4 }, () =>
        services.qa.setVote(voter, "answer", "a_c101_python_1", true),
      ),
    );
    expect(await services.qa.setVote(voter, "answer", "a_c101_python_1", true)).toEqual({
      ok: true,
      value: { voteCount: 2, voted: true },
    });
    expect(await services.qa.setVote(voter, "answer", "a_c101_python_1", false)).toEqual({
      ok: true,
      value: { voteCount: 1, voted: false },
    });
    expect(await services.qa.setVote(voter, "question", "q_c101_lab4", true)).toEqual({
      ok: false,
      error: "own_content",
    });
    expect(await services.qa.setVote(voter, "question", "q_c101_faq_final", true)).toEqual({
      ok: false,
      error: "not_found",
    });
    expect((await services.qa.setVote(voter, "reply", "r_c101_python_2_2", true)).ok).toBe(true);
  });
});

describe("Q&A parsing helpers", () => {
  it("falls back to safe defaults", () => {
    expect(parseQaTab("faq")).toBe("faq");
    expect(parseQaTab("<script>")).toBe("overview");
    expect(parseDiscussionSort("popular")).toBe("popular");
    expect(parseDiscussionSort(undefined)).toBe("latest");
    expect(parsePage("3")).toBe(3);
    expect(parsePage("-1")).toBe(1);
    expect(parsePage("99999")).toBe(1);
  });
});
