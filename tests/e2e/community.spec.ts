import { expect, test, type Browser, type Page } from "@playwright/test";
import {
  confirmSignIn,
  devSignIn,
  openDialog,
  openEmailLink,
  register,
  registerAndSignIn,
  uniqueEmail,
} from "./helpers";

/*
 * Milestone 4: following, Home activity, search, profiles, reports, moderation and admin.
 * Anything that changes state uses freshly registered students, because every test shares
 * one server.
 */

async function newPage(browser: Browser): Promise<Page> {
  const context = await browser.newContext();
  return context.newPage();
}

test("a new student follows a course and sees its activity on Home", async ({ page }) => {
  await registerAndSignIn(page, "Fatima Follow");
  const yourCourses = page.getByRole("region", { name: "Your courses" });
  await expect(yourCourses.getByText("Follow the courses you're taking")).toBeVisible();
  await expect(page.getByRole("region", { name: "Recent activity" })).toContainText(
    "Follow your courses",
  );

  await yourCourses.getByRole("link", { name: "Find your courses" }).click();
  await expect(page).toHaveURL(/\/courses\?program=prg_ce$/);
  // MTX 101: no other test adds content there, so "New" markers are predictable.
  // A click before hydration does nothing; retry like a user would.
  const following = page.getByRole("button", { name: "Following MTX 101 Calculus I" });
  await expect(async () => {
    const follow = page.getByRole("button", { name: "Follow MTX 101 Calculus I" });
    if (await follow.isVisible()) await follow.click();
    await expect(following).toHaveAttribute("aria-pressed", "true", { timeout: 1_000 });
  }).toPass({ timeout: 10_000 });

  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Home" }).click();
  await expect(
    yourCourses.getByRole("link", { name: "Study notes for MTX 101 Calculus I" }),
  ).toBeVisible();
  const recent = page.getByRole("list", { name: "Recent activity in your courses" });
  await expect(recent.getByRole("listitem").first()).toContainText("MTX 101");
  await expect(recent.getByText("New", { exact: true }).first()).toBeVisible();

  // Once Home has been seen, the same activity is no longer new.
  await expect(async () => {
    await page.reload();
    await expect(recent.getByRole("listitem").first()).toBeVisible();
    await expect(recent.getByText("New", { exact: true })).toHaveCount(0, { timeout: 1_000 });
  }).toPass({ timeout: 15_000 });

  // Unfollow from the profile.
  await page.goto("/profile");
  await page
    .getByRole("region", { name: "Courses you follow" })
    .getByRole("button", { name: "Following MTX 101 Calculus I" })
    .click();
  await expect(page.getByText("You don't follow any courses yet.")).toBeVisible();
});

test("search finds questions and answers, but not hidden notes", async ({ page }) => {
  await devSignIn(page, /^Demo Business Student/);
  const box = page.getByRole("searchbox", { name: "Search FENSpace" }).first();
  await box.fill("recursion");
  await box.press("Enter");
  await expect(page).toHaveURL(/\/search\?q=recursion$/);
  const questions = page.getByRole("region", { name: /^Questions/ });
  await questions.getByRole("link", { name: "Recursion examples beyond factorial?" }).click();
  await expect(page).toHaveURL(/\/questions\/q_c101_recursion$/);

  await page.goto("/search?q=Lab%203%20solutions");
  await expect(page.getByRole("link", { name: "Lab 3 solutions (all tasks)" })).toHaveCount(0);
  await page.goto("/search?q=x");
  await expect(page.getByText(/Use at least 2 characters/)).toBeVisible();
});

test("profiles open from the leaderboard and from author names, without email", async ({
  page,
}) => {
  await devSignIn(page, /^Demo Business Student/);
  await page.goto("/contributors?period=all");
  const first = page.getByRole("list", { name: "Top three" }).getByRole("link").first();
  const name = (await first.textContent())?.trim() ?? "";
  await first.click();
  await expect(page).toHaveURL(/\/people\/[a-f0-9]{16}$/);
  await expect(page.getByRole("heading", { level: 1, name })).toBeAttached();
  await expect(page.getByRole("region", { name: "Profile summary" })).toContainText("Points");
  await expect(page.locator("main")).not.toContainText("@");

  await page.goto("/questions/q_c101_recursion");
  await page.getByRole("link", { name: "Sara Fictional" }).first().click();
  await expect(page).toHaveURL(/\/people\/[a-f0-9]{16}$/);
  await expect(page.getByText("Sara Fictional").first()).toBeVisible();

  await page.goto("/people/0000000000000000");
  await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
});

test("students edit their program and year on their profile", async ({ page }) => {
  await registerAndSignIn(page, "Pero Profile");
  await page.goto("/profile");
  await page.getByLabel("Year of study (optional)").selectOption({ label: "3rd year" });
  await page.getByRole("button", { name: "Save profile" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Profile saved." })).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Year of study (optional)")).toHaveValue("3");
  await expect(page.getByRole("region", { name: "Profile summary" })).toContainText("3rd year");
});

test("a report reaches moderators, who hide the answer; the author sees why", async ({
  page,
  browser,
}) => {
  test.slow(); // three students in turn
  const text = `Use a debugger instead of print statements. (${Date.now()})`;
  const reason = "Copied from the graded solution.";

  // The author answers.
  await registerAndSignIn(page, "Amar Author");
  await page.goto("/questions/q_c101_recursion");
  await page.getByLabel("Your answer", { exact: true }).fill(text);
  await page.getByRole("button", { name: "Post answer" }).click();
  await expect(page.getByText("Thanks! Your answer was posted.")).toBeVisible();

  // Another student reports it.
  const reporter = await newPage(browser);
  await registerAndSignIn(reporter, "Rea Reporter");
  await reporter.goto("/questions/q_c101_recursion");
  const answer = reporter.getByRole("article", { name: "Answer by Amar Author" }).filter({
    hasText: text,
  });
  const dialog = reporter.getByRole("dialog", { name: "Report answer by Amar Author" });
  await openDialog(answer.getByRole("button", { name: "Report answer by Amar Author" }), dialog);
  await dialog.getByLabel("Copyrighted, or not allowed to be shared").check();
  await dialog.getByLabel("Details (optional)").fill("Same as the lab key.");
  await dialog.getByRole("button", { name: "Send report" }).click();
  await expect(answer.getByRole("status")).toContainText("Thanks. A moderator will review it.");
  await expect(answer).toBeVisible(); // nothing is hidden automatically

  // A moderator hides it from the queue, with a reason.
  const moderator = await newPage(browser);
  await devSignIn(moderator, /^Demo Moderator/);
  await moderator
    .getByRole("button", { name: /Account menu for Demo Moderator, \d+ open report/ })
    .waitFor();
  await moderator.goto("/admin/moderation");
  const item = moderator
    .getByRole("list", { name: "Open reports" })
    .getByRole("listitem")
    .filter({
      hasText: text,
    })
    .first();
  await expect(item).toContainText("Copyrighted, or not allowed to be shared");
  await expect(item).toContainText("Same as the lab key.");
  await expect(item).not.toContainText("Rea Reporter");
  const hide = moderator.getByRole("dialog", { name: /Hide this answer by Amar Author/ });
  await openDialog(item.getByRole("button", { name: /^Hide this answer by Amar Author/ }), hide);
  await hide.getByLabel("Reason").fill(reason);
  await hide.getByRole("button", { name: "Hide" }).click();
  await expect(moderator.getByRole("list", { name: "Open reports" }).getByText(text)).toHaveCount(
    0,
  );
  await moderator.getByRole("link", { name: /Hidden content/ }).click();
  await expect(moderator.getByRole("list", { name: "Hidden content" })).toContainText(reason);

  // Students no longer see it; the author sees it on their profile with the reason.
  await reporter.reload();
  await expect(reporter.getByText(text)).toHaveCount(0);
  await page.goto("/profile");
  const hidden = page.getByRole("region", { name: "Answers" }).getByRole("listitem").filter({
    hasText: "Hidden by a moderator",
  });
  await expect(hidden).toContainText(reason);
});

test("an admin makes a student a moderator; students can't open admin pages", async ({
  page,
  browser,
}) => {
  test.slow(); // two accounts and four admin pages
  const email = uniqueEmail("granted");
  const student = await newPage(browser);
  await registerAndSignInWith(student, "Gordana Granted", email);
  for (const path of ["/admin/users", "/admin/audit", "/admin/catalog", "/admin/moderation"]) {
    await student.goto(path);
    await expect(student.getByText("You don't have access to this area")).toBeVisible();
  }

  await devSignIn(page, /^Demo Admin/);
  await page.goto(`/admin/users?q=${encodeURIComponent(email)}`);
  const row = page.getByRole("list", { name: "Accounts" }).getByRole("listitem").first();
  await expect(row).toContainText("Gordana Granted");
  await expect(row).toContainText(email);
  const dialog = page.getByRole("dialog", { name: "Change the role of Gordana Granted" });
  await openDialog(row.getByRole("button", { name: "Change role of Gordana Granted" }), dialog);
  await dialog.getByLabel("Role").selectOption("moderator");
  await dialog.getByLabel("Reason").fill("Volunteered to moderate CSX courses.");
  await dialog.getByRole("button", { name: "Save role" }).click();
  await expect(dialog).toBeHidden();
  await expect(row).toContainText("Moderator");

  await page.goto("/admin/audit");
  await expect(
    page
      .getByRole("list", { name: "Audit log" })
      .getByRole("listitem")
      .filter({ hasText: "Volunteered to moderate CSX courses." }),
  ).toContainText("Demo Admin");

  // Admins themselves can't be changed on the site.
  await page.goto("/admin/users?q=demo.admin");
  await expect(page.getByText("You can't change your own account here.")).toBeVisible();

  // The new role applies on the student's next request.
  await student.goto("/admin/moderation");
  await expect(student.getByRole("navigation", { name: "Moderation lists" })).toBeVisible();
});

async function registerAndSignInWith(page: Page, displayName: string, email: string) {
  await register(page, { displayName, email });
  await openEmailLink(page, email);
  await confirmSignIn(page);
}
