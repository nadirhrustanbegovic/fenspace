import { expect, test, type Page } from "@playwright/test";
import { devSignIn, openDialog, registerAndSignIn } from "./helpers";

const QA = "/courses/crs_csx101/qa";

async function askQuestion(page: Page, title: string) {
  await page.goto(`${QA}?tab=discussion`);
  await page.getByRole("link", { name: "Ask a question" }).click();
  await page.getByLabel("Your question").fill(title);
  await page.getByLabel("Details (optional)").fill("Asked from an end-to-end test.");
  await page.getByRole("button", { name: "Post question" }).click();
  await expect(page).toHaveURL(/\/questions\/q_/);
  await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
  return page.url();
}

test("the overview separates official and student information and shows difficulty", async ({
  page,
}) => {
  await devSignIn(page, /^Demo Business Student/);
  await page.goto(QA);
  await expect(
    page.getByRole("navigation", { name: "Q&A sections" }).getByRole("link", { name: "Overview" }),
  ).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("heading", { name: "Fall 2026/27 overview" })).toBeVisible();
  await expect(page.getByText("Official").first()).toBeVisible();
  await expect(page.getByText("Student-reported").first()).toBeVisible();
  await expect(page.getByText("Always check the current syllabus.")).toBeVisible();
  await expect(page.getByRole("cell", { name: "Midterm exam" })).toBeVisible();

  const ada = page.getByRole("row", { name: /Fall 2026\/27 Dr\. Ada Example/ });
  await expect(ada).toContainText("3.2");
  await expect(ada).toContainText("6 ratings");
  const alan = page.getByRole("row", { name: /Fall 2026\/27 Prof\. Alan Sample/ });
  await expect(alan).toContainText(/Not enough ratings yet|ratings/);
});

test("students rate difficulty per instructor and can change their rating", async ({ page }) => {
  await registerAndSignIn(page, "Rita Rater");
  await page.goto(QA);
  await page.getByRole("radio", { name: "Prof. Alan Sample" }).check();
  await page.getByRole("radio", { name: "Difficult", exact: true }).check();
  await page.getByRole("button", { name: "Submit rating" }).click();
  await expect(page.getByText("Thanks! Your rating was saved.")).toBeVisible();
  const alan = page.getByRole("row", { name: /Fall 2026\/27 Prof\. Alan Sample/ });
  await expect(alan).toContainText("4 · Difficult");

  await page.getByRole("radio", { name: "Prof. Alan Sample" }).check();
  await page.getByRole("radio", { name: "Easy", exact: true }).check();
  await page.getByRole("button", { name: "Update my rating" }).click();
  await expect(alan).toContainText("2 · Easy");
});

test("the FAQ shows the top answer first, with alternatives on request", async ({ page }) => {
  await devSignIn(page, /^Demo Business Student/);
  await page.goto(`${QA}?tab=faq`);
  const midterm = page.getByRole("article", { name: "How should I prepare for the midterm?" });
  await expect(midterm).toContainText("Redo all lab exercises");
  await expect(midterm).toContainText("Top voted");
  await expect(midterm).toContainText("took the course in Fall 2025/26");
  await expect(midterm.getByText("Practise writing code on paper.")).toBeHidden();
  await midterm.getByText("Show 2 more answers").click();
  await expect(midterm.getByText("Practise writing code on paper.")).toBeVisible();

  await expect(page.getByText("Add a FAQ question (moderators)")).toHaveCount(0);
});

test("students answer FAQ questions and tag the semester", async ({ page }) => {
  await registerAndSignIn(page, "Faris Faq");
  const text = `Labs are compulsory, lectures are not. (${Date.now()})`;
  await page.goto(`${QA}?tab=faq`);
  await page
    .getByRole("link", {
      name: /^(Answer this question|Add another answer)\s*: Is attendance required\?$/,
    })
    .click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Is attendance required?" }),
  ).toBeVisible();
  await page.getByLabel("Your answer", { exact: true }).fill(text);
  await page
    .getByLabel("Semester you took the course (optional)")
    .selectOption({ label: "Fall 2026/27" });
  await page.getByRole("button", { name: "Post answer" }).click();
  await expect(page.getByText("Thanks! Your answer was posted.")).toBeVisible();
  // Repeated runs share one server, so pick this run's answer by its unique text.
  const answer = page
    .getByRole("article", { name: "Answer by Faris Faq" })
    .filter({ hasText: text });
  await expect(answer).toBeVisible();
  await expect(answer).toContainText("took the course in Fall 2026/27");
  await expect(answer).toContainText("Your answer");
});

test("discussion filters find unanswered and popular questions", async ({ page }) => {
  await devSignIn(page, /^Demo Business Student/);
  await page.goto(`${QA}?tab=discussion`);
  await page.getByRole("link", { name: "Unanswered" }).click();
  await expect(page).toHaveURL(/sort=unanswered/);
  await expect(
    page.getByRole("link", { name: "Does anyone know if the lab 4 deadline was extended?" }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "Is Python 3.12 fine for the labs?" })).toHaveCount(
    0,
  );

  await page.getByRole("link", { name: "Popular" }).click();
  const python = page.getByRole("article", { name: "Is Python 3.12 fine for the labs?" });
  await expect(python).toContainText("Resolved");
  await expect(python).toContainText("2 answers");

  await python.getByRole("link", { name: "Is Python 3.12 fine for the labs?" }).click();
  const answers = page.getByRole("article", { name: /^Answer by/ });
  await expect(answers.first()).toContainText("Accepted answer");
  await expect(answers.nth(1)).toContainText("Top voted");
  await expect(answers.nth(1).getByRole("list", { name: /Replies to/ })).toContainText(
    "Thanks, that was exactly my problem!",
  );
});

test("a student asks, another answers, and the asker accepts and replies", async ({
  page,
  browser,
}) => {
  await registerAndSignIn(page, "Asma Asker");
  const title = `Where can I find practice exams? ${Date.now()}`;
  const url = await askQuestion(page, title);
  // Askers can't upvote their own question.
  await expect(page.getByRole("button", { name: /^Upvote this question/ })).toHaveCount(0);

  const otherContext = await browser.newContext();
  const other = await otherContext.newPage();
  await devSignIn(other, /^Demo Business Student/);
  await other.goto(url);
  await other.getByRole("button", { name: /^Upvote this question/ }).click();
  await expect(other.getByRole("button", { name: /^Upvote this question/ })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await other
    .getByLabel("Your answer", { exact: true })
    .fill("The course page links last year's practice sheets.");
  await other.getByRole("button", { name: "Post answer" }).click();
  await expect(
    other.getByRole("article", { name: "Answer by Demo Business Student" }),
  ).toBeVisible();
  await otherContext.close();

  await page.reload();
  const answer = page.getByRole("article", { name: "Answer by Demo Business Student" });
  await answer.getByRole("button", { name: /Mark as accepted/ }).click();
  await expect(answer).toContainText("Accepted answer");
  await expect(page.getByText("Resolved").first()).toBeVisible();

  await answer.getByRole("button", { name: /^Upvote answer by Demo Business Student/ }).click();
  await expect(answer.getByRole("button", { name: /^Upvote answer by/ })).toHaveAttribute(
    "aria-pressed",
    "true",
  );

  await answer.getByRole("button", { name: /^Reply/ }).click();
  await answer.getByLabel("Reply to Demo Business Student").fill("Found them, thank you!");
  await answer.getByRole("button", { name: "Post reply" }).click();
  await expect(answer.getByRole("list", { name: /Replies to/ })).toContainText(
    "Found them, thank you!",
  );
});

test("askers edit and remove their own questions", async ({ page }) => {
  await registerAndSignIn(page, "Edin Editor");
  const title = `Is the lab room changing? ${Date.now()}`;
  await askQuestion(page, title);
  const dialog = page.getByRole("dialog", { name: "Edit your question" });
  await openDialog(page.getByRole("button", { name: "Edit", exact: true }).first(), dialog);
  await dialog.getByLabel("Question").fill(`${title} (updated)`);
  await dialog.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("heading", { level: 1, name: `${title} (updated)` })).toBeVisible();
  await expect(page.getByText("· edited")).toBeVisible();

  await page.getByRole("button", { name: "Remove" }).first().click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Remove question" }).click();
  await expect(page).toHaveURL(/\/courses\/crs_csx101\/qa\?tab=discussion$/);
  await expect(page.getByRole("link", { name: `${title} (updated)` })).toHaveCount(0);
});

test("moderators curate the FAQ and promote discussion questions", async ({ page, browser }) => {
  await registerAndSignIn(page, "Paula Promoted");
  const title = `Are lab solutions published after the deadline? ${Date.now()}`;
  const url = await askQuestion(page, title);
  await expect(page.getByRole("button", { name: "Add to FAQ" })).toHaveCount(0);

  const modContext = await browser.newContext();
  const moderator = await modContext.newPage();
  await devSignIn(moderator, /^Demo Moderator/);
  await moderator.goto(url);
  await moderator.getByRole("button", { name: "Add to FAQ" }).click();
  // The breadcrumb now points to the FAQ, and the promote button is gone.
  await expect(
    moderator.getByRole("navigation", { name: "Breadcrumb" }).getByRole("link", { name: "FAQ" }),
  ).toBeVisible();
  await expect(moderator.getByRole("button", { name: "Add to FAQ" })).toHaveCount(0);

  const faqTitle = `Can I bring a cheat sheet to the final? ${Date.now()}`;
  await moderator.goto(`${QA}?tab=faq`);
  await moderator.getByText("Add a FAQ question (moderators)").click();
  await moderator.getByLabel("Question", { exact: true }).fill(faqTitle);
  await moderator.getByRole("button", { name: "Add to FAQ" }).click();
  await expect(moderator.getByText("FAQ question added.")).toBeVisible();
  const created = moderator.getByRole("article", { name: faqTitle });
  await expect(created).toContainText("No answers yet");
  await expect(
    created.getByRole("link", { name: /^Answer this question\s*: Can I bring a cheat sheet/ }),
  ).toBeVisible();
  await modContext.close();

  await page.goto(`${QA}?tab=faq`);
  const promoted = page.getByRole("article", { name: title });
  await expect(promoted).toContainText("Asked by Paula Promoted in the discussion");
  await page.goto(`${QA}?tab=discussion`);
  await expect(page.getByRole("link", { name: title })).toHaveCount(0);
});
