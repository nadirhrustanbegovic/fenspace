import { expect, test, type Page } from "@playwright/test";
import {
  answerQuestion,
  askQuestion,
  DEMO,
  expectNoSidewaysScroll,
  newSignedOutPage,
  MODERATOR_STATE,
  registerAndSignIn,
  uniqueEmail,
  uniqueTitle,
} from "./helpers.ts";

// Tests run in parallel against one server (desktop and phone at once): each test asks its
// own questions with unique titles and checks only those, never counts others can change.

/** Accepts the confirm() dialog of the next action. */
function acceptNextDialog(page: Page) {
  page.once("dialog", (dialog) => dialog.accept());
}

test("the overview shows the semester's facts with their sources, and students rate the difficulty", async ({
  page,
  request,
}) => {
  await registerAndSignIn(page, request);
  await page.goto("/courses/1/qa");
  await expect(
    page.getByRole("navigation", { name: "Course Q&A" }).getByRole("link", { name: "Overview" }),
  ).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("heading", { name: /^About (Fall|Spring) / })).toBeVisible();
  await expect(page.getByText("Taught by Ana Example")).toBeVisible();
  await expect(page.getByText(/Always check the current syllabus/)).toBeVisible();

  const assessment = page.getByRole("region", { name: "Assessment" });
  await expect(assessment.getByText("Official")).toBeVisible();
  await expect(assessment.getByRole("row", { name: "Final exam 40%" })).toBeVisible();
  await expect(assessment.getByRole("row", { name: "Total 100%" })).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Study advice" }).getByText("Student-reported"),
  ).toBeVisible();

  const difficulty = page.getByRole("region", { name: "Difficulty" });
  const current = difficulty.getByRole("listitem").filter({ hasText: "Ana Example" });
  const past = difficulty.getByRole("listitem").filter({ hasText: "Mirza Sample" });
  await expect(past.getByText("Not enough ratings yet.")).toBeVisible();
  await current.getByRole("button", { name: "Rate" }).click();
  await expect(current.getByText("Choose a difficulty from 1 to 5.")).toBeVisible();
  await current.getByLabel("Your rating").selectOption("4");
  await current.getByRole("button", { name: "Rate" }).click();
  await expect(current.getByRole("status")).toHaveText("Thanks, your rating was saved.");
  await expect(current.getByRole("button", { name: "Update" })).toBeVisible();

  await page.reload();
  await expect(current.getByLabel("Your rating")).toHaveValue("4");

  await page.getByRole("navigation", { name: "Semester" }).getByRole("link").nth(1).click();
  await expect(page).toHaveURL(`/courses/1/qa/${DEMO.csx101.past}`);
  await expect(page.getByText(/^There's no overview for .+ yet\./)).toBeVisible();

  await page.goto(`/courses/${DEMO.csx499.courseId}/qa`);
  await expect(
    page.getByRole("heading", { name: "No semester is listed for this course yet" }),
  ).toBeVisible();
});

// Pages here start signed in as the demo moderator (moderator.setup.ts). Desktop and phone share
// that one session, so never sign in on `page` here: it would replace and end the session.
test.describe("as the demo moderator", () => {
  test.use({ storageState: MODERATOR_STATE });

  test("moderators add FAQ entries, and students answer them", async ({
    page,
    request,
    browser,
  }) => {
    const title = uniqueTitle("Are past exams shared anywhere?");
    await page.goto(`/courses/2/qa/${DEMO.csx210.current}/faq`);
    await page.getByRole("button", { name: "Add FAQ entry" }).click();
    await page.getByRole("button", { name: "Add to FAQ" }).click();
    await expect(page.getByText("Write your question.")).toBeVisible();
    await page.getByLabel("Question").fill(title);
    await page.getByRole("button", { name: "Add to FAQ" }).click();
    await expect(page.getByRole("status")).toHaveText("The FAQ entry was added.");
    const entry = page.getByRole("article", { name: title });
    await expect(entry.getByText("No answers yet.")).toBeVisible();

    const student = await newSignedOutPage(browser);
    await registerAndSignIn(student, request, uniqueEmail(), "Faris Helper");
    await student.goto(`/courses/2/qa/${DEMO.csx210.current}/faq`);
    await expect(student.getByRole("button", { name: "Add FAQ entry" })).toHaveCount(0);
    await student
      .getByRole("article", { name: title })
      .getByRole("link", { name: `Add an answer to “${title}”` })
      .click();
    await expect(student).toHaveURL(/\/questions\/\d+#your-answer$/);
    await expect(student.getByLabel("Answer", { exact: true })).toBeFocused();
    await student
      .getByLabel("Answer", { exact: true })
      .fill("Yes, the course page has the last two years.");
    await student.getByLabel("Semester you took the course (optional)").selectOption({ index: 1 });
    await student.getByRole("button", { name: "Post answer" }).click();
    await expect(student.getByRole("status")).toHaveText("Your answer was posted.");
    await expect(student.getByRole("heading", { name: "1 answer" })).toBeVisible();
    await expect(
      student
        .getByRole("article", { name: "Answer by Faris Helper" })
        .getByText("Your answer", { exact: true }),
    ).toBeVisible();

    await student.goto(`/courses/2/qa/${DEMO.csx210.current}/faq`);
    const answered = student.getByRole("article", { name: title });
    await expect(answered.getByText("Yes, the course page has the last two years.")).toBeVisible();
    await expect(answered.getByText(/^by Faris Helper · .+ · (Fall|Spring) /)).toBeVisible();
    await student.context().close();
  });

  test("moderators lock a discussion and move it into the FAQ", async ({
    page,
    request,
    browser,
  }) => {
    const title = uniqueTitle("Will the exam dates be announced early?");
    const asker = await newSignedOutPage(browser);
    await registerAndSignIn(asker, request, uniqueEmail(), "Lejla Curious");
    const questionId = await askQuestion(asker, { courseId: DEMO.eex201.courseId, title: title });
    await asker.context().close();

    await page.goto(`/questions/${questionId}`);
    // Locking needs a reason for the audit log (D-51); the box opens in place.
    await page.getByRole("button", { name: "Lock discussion" }).click();
    await page.getByRole("button", { name: "Lock discussion" }).click();
    await expect(page.getByText("Give a short reason.")).toBeVisible();
    await page
      .getByLabel("Why are you locking the discussion?")
      .fill("The department announces exam dates.");
    await page.getByRole("button", { name: "Lock discussion" }).click();
    await expect(page.getByRole("status")).toHaveText("The discussion is locked.");
    await expect(page.getByText(/This discussion is locked by a moderator/)).toBeVisible();
    await expect(page.getByRole("button", { name: "Post answer" })).toHaveCount(0);
    await page.getByRole("button", { name: "Unlock" }).click();
    await page.getByLabel("Why are you unlocking the discussion?").fill("Dates are out now.");
    await page.getByRole("button", { name: "Unlock" }).click();
    await expect(page.getByRole("status")).toHaveText("The discussion is open again.");
    await expect(page.getByRole("button", { name: "Post answer" })).toBeVisible();

    acceptNextDialog(page);
    await page.getByRole("button", { name: "Move to FAQ" }).click();
    await expect(page.getByRole("status")).toHaveText("The question is now part of the FAQ.");
    await expect(page.getByText("Moved into the FAQ from the discussion.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Move to FAQ" })).toHaveCount(0);

    await page
      .getByRole("navigation", { name: "Breadcrumb" })
      .getByRole("link", { name: "FAQ" })
      .click();
    const entry = page.getByRole("article", { name: title });
    await expect(entry.getByText("Asked by Lejla Curious")).toBeVisible();
  });
});

test("a student asks a question, a classmate answers, and the asker accepts the answer", async ({
  page,
  request,
  browser,
}) => {
  const title = uniqueTitle("Which chapters does the first quiz cover?");
  await registerAndSignIn(page, request, uniqueEmail(), "Amra Asker");
  await page.goto(`/courses/1/qa/${DEMO.csx101.current}/discussion`);
  await page.getByRole("link", { name: "Ask a question" }).first().click();
  await expect(page).toHaveURL(`/courses/1/qa/${DEMO.csx101.current}/ask`);
  await page.getByRole("button", { name: "Post question" }).click();
  await expect(page.getByText("Write your question.")).toBeVisible();
  await expect(page.getByLabel("Your question")).toBeFocused();
  await page.getByLabel("Your question").fill("Quiz?");
  await page.getByRole("button", { name: "Post question" }).click();
  await expect(
    page.getByText("Use at least 10 characters so others understand the question."),
  ).toBeVisible();
  await page.getByLabel("Your question").fill(title);
  await page
    .getByLabel("Details (optional)")
    .fill("The syllabus says chapter 2,\nbut the slides say 3.");
  await expect(page.getByLabel("Semester (optional)")).toHaveValue(String(DEMO.csx101.current));
  await page.getByRole("button", { name: "Post question" }).click();

  await expect(page).toHaveURL(/\/questions\/\d+$/);
  const questionUrl = page.url();
  await expect(page.getByRole("status")).toContainText("Your question was posted.");
  await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
  await expect(page.getByText("but the slides say 3.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "0 answers" })).toBeVisible();

  const classmate = await newSignedOutPage(browser);
  await registerAndSignIn(classmate, request, uniqueEmail(), "Bilal Answerer");
  await classmate.goto(questionUrl);
  await classmate.getByRole("button", { name: `Upvote the question “${title}”, 0 votes` }).click();
  await expect(
    classmate.getByRole("button", { name: `Upvote the question “${title}”, 1 vote` }),
  ).toHaveAttribute("aria-pressed", "true");
  await classmate.getByRole("button", { name: "Post answer" }).click();
  await expect(classmate.getByText("Write your answer.")).toBeVisible();
  await classmate
    .getByLabel("Answer", { exact: true })
    .fill("Chapters 2 and 3, the lecturer said so in week 2.");
  await classmate.getByRole("button", { name: "Post answer" }).click();
  await expect(classmate.getByRole("heading", { name: "1 answer" })).toBeVisible();
  await expect(classmate.getByRole("button", { name: /^Accept answer/ })).toHaveCount(0);
  await classmate.context().close();

  await page.reload();
  const answer = page.getByRole("article", { name: "Answer by Bilal Answerer" });
  await answer.getByRole("button", { name: "Accept answer by Bilal Answerer" }).click();
  await expect(page.getByRole("status")).toHaveText(
    "You accepted this answer. It's now shown first.",
  );
  await expect(answer.getByText("Accepted answer")).toBeVisible();
  await expect(page.getByText("Resolved", { exact: true })).toBeVisible();

  await answer.getByRole("button", { name: "Reply to the answer by Bilal Answerer" }).click();
  await answer.getByLabel("Your reply").fill("Thanks, that clears it up!");
  await answer.getByRole("button", { name: "Post reply" }).click();
  await expect(page.getByRole("status")).toHaveText("Your reply was posted.");
  await expect(
    answer
      .getByRole("list", { name: "Replies to the answer by Bilal Answerer" })
      .getByText("Thanks, that clears it up!"),
  ).toBeVisible();

  await page
    .getByRole("navigation", { name: "Breadcrumb" })
    .getByRole("link", { name: "Discussion" })
    .click();
  const summary = page.getByRole("article", { name: title });
  await expect(summary.getByText("Resolved")).toBeVisible();
  await expect(summary.getByText("1 answer", { exact: true })).toBeVisible();
  await expect(summary.getByText("1 vote", { exact: true })).toBeVisible();
});

test("the discussion can show the most upvoted or the unanswered questions", async ({
  page,
  request,
  browser,
}) => {
  await registerAndSignIn(page, request);
  const quiet = uniqueTitle("Is there a lab in the first week?");
  const popular = uniqueTitle("Where can I find old midterms?");
  await askQuestion(page, { courseId: 5, title: popular });
  await askQuestion(page, { courseId: 5, title: quiet });

  const classmate = await newSignedOutPage(browser);
  await registerAndSignIn(classmate, request);
  const discussion = await classmate.request.get("/api/courses/5/discussion");
  const items = (
    (await discussion.json()) as { discussion: { items: { id: number; title: string }[] } }
  ).discussion.items;
  const popularId = items.filter((item) => item.title === popular)[0].id;
  await classmate.request.put(`/api/questions/${popularId}/vote`, { data: { voted: true } });
  await answerQuestion(classmate, popularId, "The library keeps a folder of them.");
  await classmate.context().close();

  await page.goto(`/courses/5/qa/${DEMO.bux101.current}/discussion`);
  const titles = page.getByRole("list").getByRole("heading", { level: 3 });
  /** True when `first` is listed above `second`. */
  async function above(first: string, second: string) {
    const shown = await titles.allTextContents();
    return shown.indexOf(first) !== -1 && shown.indexOf(first) < shown.indexOf(second);
  }
  await expect.poll(() => above(quiet, popular)).toBe(true);

  await page.getByRole("button", { name: "Most votes" }).click();
  await expect(page.getByRole("button", { name: "Most votes" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect.poll(() => above(popular, quiet)).toBe(true);

  await page.getByRole("button", { name: "Unanswered" }).click();
  await expect(page.getByRole("article", { name: quiet })).toBeVisible();
  await expect(page.getByRole("article", { name: popular })).toHaveCount(0);

  // The choice is kept when coming back from a question.
  await page.getByRole("link", { name: quiet }).click();
  await page.goBack();
  await expect(page.getByRole("button", { name: "Unanswered" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
});

test("authors edit and remove their own questions and answers", async ({ page, request }) => {
  await registerAndSignIn(page, request, uniqueEmail(), "Emir Editor");
  const title = uniqueTitle("How long is the final exam?");
  const questionId = await askQuestion(page, { courseId: 3, title: title });
  await page.goto(`/questions/${questionId}`);

  const changed = uniqueTitle("How long is the final exam in minutes?");
  await page.getByRole("button", { name: "Edit the question" }).click();
  await page.getByLabel("Question").fill(changed);
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("status")).toHaveText("Your question was updated.");
  await expect(page.getByRole("heading", { level: 1, name: changed })).toBeVisible();

  await page.getByLabel("Answer", { exact: true }).fill("I think it was 120 minutes last year.");
  await page.getByRole("button", { name: "Post answer" }).click();
  const answer = page.getByRole("article", { name: "Answer by Emir Editor" });
  await expect(answer.getByText("I think it was 120 minutes last year.")).toBeVisible();
  await answer.getByRole("button", { name: "Edit your answer" }).click();
  await answer.getByLabel("Edit your answer").fill("It was 90 minutes last year.");
  await answer.getByRole("button", { name: "Save answer" }).click();
  await expect(answer.getByText("It was 90 minutes last year.")).toBeVisible();
  await expect(answer.getByText(/ · edited$/)).toBeVisible();

  acceptNextDialog(page);
  await answer.getByRole("button", { name: "Remove your answer" }).click();
  await expect(page.getByRole("status")).toHaveText("Your answer was removed.");
  await expect(page.getByRole("heading", { name: "0 answers" })).toBeVisible();

  acceptNextDialog(page);
  await page.getByRole("button", { name: "Remove the question" }).click();
  await expect(page).toHaveURL(/\/courses\/3\/qa\/\d+\/discussion$/);
  await expect(page.getByRole("status")).toHaveText("Your question was removed.");
  await expect(page.getByRole("article", { name: changed })).toHaveCount(0);

  await page.goto(`/questions/${questionId}`);
  await expect(page.getByText("This question doesn't exist or was removed.")).toBeVisible();
});

test("the Q&A pages fit a phone screen", async ({ page, request }) => {
  await registerAndSignIn(page, request);
  const questionId = await askQuestion(page, {
    courseId: 1,
    title: uniqueTitle("A rather long question about recursion and iteration in labs"),
    details: "Some details that wrap over several lines on a small phone screen.",
  });
  await answerQuestion(page, questionId, "An answer that also needs to wrap on a narrow screen.");
  await page.setViewportSize({ width: 320, height: 700 });
  const paths = [
    "/courses/1/qa",
    `/courses/1/qa/${DEMO.csx101.current}/faq`,
    `/courses/1/qa/${DEMO.csx101.current}/discussion`,
    `/courses/1/qa/${DEMO.csx101.current}/ask`,
    `/questions/${questionId}`,
  ];
  for (let i = 0; i < paths.length; i++) {
    await page.goto(paths[i]);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expectNoSidewaysScroll(page);
  }
});
