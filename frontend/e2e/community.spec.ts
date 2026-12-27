import { expect, test, type Page } from "@playwright/test";
import {
  answerQuestion,
  askQuestion,
  DEMO,
  expectNoSidewaysScroll,
  newSignedOutPage,
  registerAndSignIn,
  shareNote,
  uniqueEmail,
  uniqueTitle,
} from "./helpers.ts";

// Phase 5: Home, following, Top Contributors, profiles and search. Tests run in parallel
// against one server, so each one makes its own students and posts with unique names and
// checks only those, never totals or ranks that other tests can change.

/** Follows a course through the API as the student signed in on the page. */
async function follow(page: Page, courseId: number) {
  const res = await page.request.put(`/api/courses/${courseId}/follow`, {
    data: { following: true },
  });
  expect(res.status()).toBe(200);
}

test("following a course in Courses or on its page puts it on Home", async ({ page, request }) => {
  await registerAndSignIn(page, request);
  const yourCourses = page.getByRole("region", { name: "Your courses" });
  await expect(
    yourCourses.getByRole("heading", { name: "Follow the courses you're taking" }),
  ).toBeVisible();

  await yourCourses.getByRole("link", { name: "Find your courses" }).click();
  await expect(page).toHaveURL("/courses");
  const followIntro = page.getByRole("button", {
    name: "Follow CSX101 Introduction to Programming",
  });
  await expect(followIntro).toHaveAttribute("aria-pressed", "false");
  await followIntro.click();
  await expect(
    page.getByRole("button", { name: "Following CSX101 Introduction to Programming" }),
  ).toHaveAttribute("aria-pressed", "true");

  await page.goto(`/courses/${DEMO.mtx101.courseId}/notes`);
  await page.getByRole("button", { name: "Follow MTX101 Calculus I" }).click();
  await expect(page.getByRole("button", { name: "Following MTX101 Calculus I" })).toBeVisible();

  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Home" }).click();
  await expect(yourCourses.getByText("2 courses you follow")).toBeVisible();
  const list = yourCourses.getByRole("list", { name: "Courses you follow" });
  await expect(list.getByRole("listitem")).toHaveCount(2);
  await expect(list.getByRole("link", { name: "Study notes for MTX101 Calculus I" })).toBeVisible();

  // Unfollowing from Home keeps the row until the next visit, so a slip is easy to undo.
  await list.getByRole("button", { name: "Following MTX101 Calculus I" }).click();
  await expect(list.getByRole("button", { name: "Follow MTX101 Calculus I" })).toBeVisible();
  await page.reload();
  await expect(yourCourses.getByText("1 course you follow")).toBeVisible();
  await expect(list.getByRole("listitem")).toHaveCount(1);
});

test("a classmate's posts show up on Home as new, and answers to your question under For you", async ({
  page,
  request,
  browser,
}) => {
  await registerAndSignIn(page, request);
  await follow(page, DEMO.csx210.courseId);
  const questionTitle = uniqueTitle("How do heaps stay balanced?");
  const questionId = await askQuestion(page, {
    courseId: DEMO.csx210.courseId,
    title: questionTitle,
  });

  const classmateName = uniqueTitle("Tarik");
  const classmate = await newSignedOutPage(browser);
  await registerAndSignIn(classmate, request, uniqueEmail("classmate"), classmateName);
  await answerQuestion(classmate, questionId, "They keep a complete tree, filled level by level.");
  const noteTitle = uniqueTitle("Heap cheat sheet");
  const noteId = await shareNote(classmate, {
    offeringId: DEMO.csx210.current,
    weekNumber: 2,
    title: noteTitle,
  });
  await classmate.context().close();

  const seen = page.waitForResponse((response) => response.url().endsWith("/api/home/seen"));
  await page.goto("/dashboard");
  const forYou = page.getByRole("list", { name: "Activity on your posts" });
  const answered = forYou.getByRole("listitem").filter({ hasText: questionTitle });
  await expect(answered).toContainText(`${classmateName} answered your question`);
  await expect(answered.getByText("New", { exact: true })).toBeVisible();

  const recent = page.getByRole("list", { name: "Recent activity in your courses" });
  const shared = recent.getByRole("listitem").filter({ hasText: noteTitle });
  await expect(shared).toContainText(`${classmateName} shared`);
  await expect(shared.getByText("New", { exact: true })).toBeVisible();
  expect((await seen).status()).toBe(200);

  // The line links to the note, which gets the focus on its week page.
  await shared.getByRole("link", { name: `“${noteTitle}”` }).click();
  await expect(page).toHaveURL(
    `/courses/${DEMO.csx210.courseId}/notes/${DEMO.csx210.current}/weeks/2#note-${noteId}`,
  );
  await expect(page.locator(`#note-${noteId}`)).toBeFocused();

  // Seen once, they're no longer new.
  await page.goto("/dashboard");
  await expect(shared).toBeVisible();
  await expect(shared.getByText("New", { exact: true })).toHaveCount(0);
  await expect(answered.getByText("New", { exact: true })).toHaveCount(0);

  // The classmate's name leads to their public profile: their posts, but no email.
  await shared.getByRole("link", { name: classmateName }).click();
  await expect(page).toHaveURL(/\/people\/[a-f0-9]{16}$/);
  await expect(page.getByRole("heading", { level: 1, name: classmateName })).toBeVisible();
  await expect(page.getByText("Computer Engineering · 3rd year")).toBeVisible();
  const notes = page.getByRole("region", { name: "Notes" });
  await expect(notes.getByRole("link", { name: noteTitle })).toBeVisible();
  const answers = page.getByRole("region", { name: "Answers" });
  await expect(answers.getByRole("link", { name: questionTitle })).toBeVisible();
  await expect(page.getByRole("region", { name: "Questions" })).toContainText(
    `${classmateName} hasn't asked any questions yet.`,
  );
  await expect(page.getByText(`@student.ius.edu.ba`)).toHaveCount(0);
});

test("Top Contributors shows your own place and explains the points", async ({ page, request }) => {
  await registerAndSignIn(page, request);
  await page.goto("/contributors");
  await expect(page.getByRole("heading", { level: 1, name: "Top Contributors" })).toBeVisible();
  await expect(page.getByText(/^You don't have any points this semester yet\./)).toBeVisible();

  await askQuestion(page, { courseId: DEMO.csx101.courseId, title: uniqueTitle("Points test") });
  await page.reload();
  const periods = page.getByRole("navigation", { name: "Time period" });
  await expect(periods.getByRole("link", { name: "This semester" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(page.getByText(/^You're #\d+ of \d+ with 1 point\.$/)).toBeVisible();

  await periods.getByRole("link", { name: "All time" }).click();
  await expect(page).toHaveURL("/contributors/all");
  await expect(periods.getByRole("link", { name: "All time" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(page.getByText(/^You're #\d+ of \d+ with 1 point\.$/)).toBeVisible();
  await expect(page.getByRole("list", { name: "Top three" }).getByRole("listitem")).toHaveCount(3);

  await page.getByText("How points work").click();
  await expect(page.getByRole("row", { name: "Note shared 5 points" })).toBeVisible();
  await expect(page.getByRole("row", { name: "Question asked 1 point" })).toBeVisible();
});

test("students edit their program and year on their profile", async ({ page, request }) => {
  const email = await registerAndSignIn(page, request);
  await page.getByRole("button", { name: /^Account menu for/ }).click();
  await page.getByRole("link", { name: "Profile" }).click();
  await expect(page).toHaveURL("/profile");
  await expect(page.getByRole("heading", { level: 1, name: "Your profile" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Private" })).toContainText(email);
  await expect(page.getByText("Computer Engineering · 3rd year")).toBeVisible();

  const edit = page.getByRole("region", { name: "Edit your profile" });
  await expect(edit.getByLabel("Study program")).toHaveValue("2");
  await edit.getByLabel("Study program").selectOption({ label: "Software Engineering" });
  await edit.getByLabel("Year of study (optional)").selectOption({ label: "4th year" });
  await edit.getByRole("button", { name: "Save profile" }).click();
  await expect(edit.getByRole("status")).toHaveText("Your profile was saved.");
  await expect(page.getByText("Software Engineering · 4th year")).toBeVisible();

  await page.getByRole("link", { name: "See your public profile" }).click();
  await expect(page).toHaveURL(/\/people\/[a-f0-9]{16}$/);
  await expect(page.getByText("This is how other students see your profile.")).toBeVisible();
  await expect(page.getByText("Software Engineering · 4th year")).toBeVisible();
  await expect(page.getByText(email)).toHaveCount(0);

  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Home" }).click();
  await expect(page.getByText("Software Engineering · 4th year")).toBeVisible();
});

test("an unknown profile says so", async ({ page, request }) => {
  await registerAndSignIn(page, request);
  await page.goto("/people/0000000000000000");
  await expect(page.getByText("This profile doesn't exist.")).toBeVisible();
});

test("search finds a question from the header, whatever the accents", async ({ page, request }) => {
  await registerAndSignIn(page, request);
  const title = uniqueTitle("Šifriranje čvorova");
  const suffix = title.split(" ")[2];
  const questionId = await askQuestion(page, { courseId: DEMO.csx101.courseId, title: title });

  await page.getByRole("link", { name: "Search", exact: true }).click();
  await expect(page).toHaveURL("/search");
  const box = page.getByRole("searchbox", { name: "Search FENSpace" });
  await expect(box).toBeFocused();

  await box.fill("s");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect(page.getByText("Type at least 2 characters.")).toBeVisible();

  await box.fill(`sifriranje CVOROVA ${suffix}`);
  await box.press("Enter");
  await expect(page).toHaveURL(`/search/sifriranje%20CVOROVA%20${suffix}`);
  await expect(page.getByRole("status")).toHaveText(`1 result for “sifriranje CVOROVA ${suffix}”`);
  const questions = page.getByRole("region", { name: /^Questions/ });
  await expect(questions.getByText("CSX101 · Discussion · by Lena Sample")).toBeVisible();
  await questions.getByRole("link", { name: title }).click();
  await expect(page).toHaveURL(`/questions/${questionId}`);

  // Back returns to the results, with the words still in the box.
  await page.goBack();
  await expect(box).toHaveValue(`sifriranje CVOROVA ${suffix}`);

  await box.fill(`nothing matches ${suffix}`);
  await box.press("Enter");
  await expect(
    page.getByRole("heading", { name: `Nothing found for “nothing matches ${suffix}”` }),
  ).toBeVisible();
});

test("the community pages fit a phone screen without sideways scrolling", async ({
  page,
  request,
}) => {
  await registerAndSignIn(page, request, uniqueEmail(), "Emina Contributor-Longname");
  await follow(page, DEMO.csx101.courseId);
  await follow(page, DEMO.eex201.courseId);
  await askQuestion(page, {
    courseId: DEMO.csx101.courseId,
    title: uniqueTitle("A rather long question title about recursion depth limits"),
  });

  await page.goto("/dashboard");
  await expect(page.getByRole("list", { name: "Courses you follow" })).toBeVisible();
  await expectNoSidewaysScroll(page);
  await page.goto("/courses");
  await expect(page.getByRole("button", { name: /^Follow(ing)? CSX210/ })).toBeVisible();
  await expectNoSidewaysScroll(page);
  await page.goto("/contributors/all");
  await expect(page.getByRole("list", { name: "Top three" })).toBeVisible();
  await expectNoSidewaysScroll(page);
  await page.goto("/profile");
  await expect(page.getByRole("region", { name: "Edit your profile" })).toBeVisible();
  await expectNoSidewaysScroll(page);
  await page.getByRole("link", { name: "See your public profile" }).click();
  await expect(page.getByRole("region", { name: "Questions" }).getByRole("listitem")).toHaveCount(
    1,
  );
  await expectNoSidewaysScroll(page);
  await page.goto("/search/recursion");
  await expect(page.getByRole("status")).toContainText("for “recursion”");
  await expectNoSidewaysScroll(page);
});
