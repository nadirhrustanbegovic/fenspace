import { expect, test } from "@playwright/test";
import {
  ADMIN_STATE,
  answerQuestion,
  askQuestion,
  DEMO,
  expectNoSidewaysScroll,
  MODERATOR_STATE,
  newSignedOutPage,
  registerAndSignIn,
  uniqueEmail,
  uniqueTitle,
} from "./helpers.ts";

// Reports, the moderation queue, users and roles, the audit log and the catalog (phase 6).
// Desktop and phone runs share one database, so each run uses its own posts and courses.

test.describe("as the demo moderator", () => {
  test.use({ storageState: MODERATOR_STATE });

  test("a student reports a question, a moderator hides it, and the author sees why", async ({
    page,
    request,
    browser,
  }) => {
    const title = uniqueTitle("Can I bring notes to the lab exam?");
    const author = await newSignedOutPage(browser);
    await registerAndSignIn(author, request, uniqueEmail(), "Tarik Author");
    const questionId = await askQuestion(author, { courseId: DEMO.csx210.courseId, title: title });

    const reporter = await newSignedOutPage(browser);
    await registerAndSignIn(reporter, request, uniqueEmail(), "Hana Reporter");
    await reporter.goto(`/questions/${questionId}`);
    await reporter.getByRole("button", { name: `Report the question “${title}”` }).click();
    await reporter.getByRole("button", { name: "Send report" }).click();
    await expect(reporter.getByText("Choose a reason.")).toBeVisible();
    await reporter.getByLabel("Private or sensitive information").check();
    await reporter.getByLabel("Details (optional)").fill("It has a phone number in it.");
    await reporter.getByRole("button", { name: "Send report" }).click();
    await expect(reporter.getByRole("status")).toHaveText("Reported. A moderator will look at it.");
    await reporter.reload();
    await expect(reporter.getByRole("status")).toHaveText("Reported");
    await expectNoSidewaysScroll(reporter);

    // The account menu leads moderators to their tools.
    await page.goto("/dashboard");
    await page.getByRole("button", { name: /^Account menu/ }).click();
    await page.getByRole("link", { name: "Moderation", exact: true }).click();
    await expect(page).toHaveURL("/admin");
    await page.getByRole("link", { name: "Moderation queue" }).click();
    const item = page.getByRole("article", { name: title });
    await expect(item.getByText("Private or sensitive information")).toBeVisible();
    await expect(item.getByText("It has a phone number in it.")).toBeVisible();
    await expect(item).not.toContainText("Hana Reporter");
    await expectNoSidewaysScroll(page);

    await item.getByRole("button", { name: `Hide post “${title}”` }).click();
    await item.getByLabel("Why are you hiding this post?").fill("Shares a phone number");
    await item.getByRole("button", { name: "Hide post" }).click();
    await expect(page.getByRole("status")).toHaveText(
      `“${title}” was hidden and its reports were closed.`,
    );

    await page.getByRole("link", { name: /^Hidden posts/ }).click();
    const hidden = page.getByRole("article", { name: title });
    await expect(hidden.getByText(/Reason: Shares a phone number/)).toBeVisible();

    // Students can't open it any more; its author sees the reason on their profile.
    await reporter.goto(`/questions/${questionId}`);
    await expect(reporter.getByRole("heading", { name: "Not found" })).toBeVisible();
    await author.goto("/profile");
    const list = author.getByRole("region", { name: "Hidden by a moderator" });
    await expect(list.getByText(`Question in CSX210: “${title}”`)).toBeVisible();
    await expect(list.getByText("Shares a phone number")).toBeVisible();
    await expectNoSidewaysScroll(author);

    await hidden.getByRole("button", { name: `Restore “${title}”` }).click();
    await hidden.getByLabel("Why are you restoring this post?").fill("The number was removed");
    await hidden.getByRole("button", { name: "Restore post" }).click();
    await expect(page.getByRole("status")).toHaveText(`“${title}” was restored.`);
    await reporter.goto(`/questions/${questionId}`);
    await expect(reporter.getByRole("heading", { name: title })).toBeVisible();

    await page.getByRole("link", { name: "Closed reports" }).click();
    await expect(page.getByText(`Question in CSX210: “${title}”`)).toBeVisible();
    await author.context().close();
    await reporter.context().close();
  });

  test("moderators hide an answer in place and dismiss reports on posts that are fine", async ({
    page,
    request,
    browser,
  }) => {
    const title = uniqueTitle("Is there a lab this week?");
    const asker = await newSignedOutPage(browser);
    await registerAndSignIn(asker, request, uniqueEmail(), "Ena Asker");
    const questionId = await askQuestion(asker, { courseId: DEMO.csx210.courseId, title: title });
    const helper = await newSignedOutPage(browser);
    await registerAndSignIn(helper, request, uniqueEmail(), "Mak Helper");
    await answerQuestion(helper, questionId, "Copy last year's lab report, nobody checks.");
    await answerQuestion(helper, questionId, "Yes, the lab is on Thursday as usual.");
    await helper.context().close();

    await asker.goto(`/questions/${questionId}`);
    const fine = asker
      .getByRole("article", { name: "Answer by Mak Helper" })
      .filter({ hasText: "Thursday" });
    await fine.getByRole("button", { name: "Report the answer by Mak Helper" }).click();
    await fine.getByLabel("Inaccurate or misleading").check();
    await fine.getByRole("button", { name: "Send report" }).click();
    await expect(fine.getByRole("status")).toHaveText("Reported. A moderator will look at it.");
    await asker.context().close();

    await page.goto(`/questions/${questionId}`);
    const copying = page
      .getByRole("article", { name: "Answer by Mak Helper" })
      .filter({ hasText: "Copy last year's" });
    await copying.getByRole("button", { name: "Hide the answer by Mak Helper" }).click();
    await copying
      .getByLabel("Why are you hiding the answer by Mak Helper?")
      .fill("Encourages copying lab reports");
    await copying.getByRole("button", { name: "Hide post" }).click();
    await expect(page.getByRole("status")).toHaveText(
      "The answer was hidden, together with its replies. You can restore it from the moderation queue.",
    );
    await expect(page.getByText("Copy last year's lab report")).toHaveCount(0);

    await page.goto("/admin/moderation");
    const reported = page.getByRole("article", { name: title });
    await expect(reported.getByText("Inaccurate or misleading")).toBeVisible();
    await reported.getByRole("button", { name: `Dismiss reports on “${title}”` }).click();
    await reported.getByLabel("Why can the post stay?").fill("The lab really is on Thursday");
    await reported.getByRole("button", { name: "Dismiss reports" }).click();
    await expect(page.getByRole("status")).toHaveText(`The reports on “${title}” were dismissed.`);
    await expect(page.getByRole("article", { name: title })).toHaveCount(0);
  });
});

test.describe("as the demo admin", () => {
  test.use({ storageState: ADMIN_STATE });

  test("admins make a student a moderator, suspend the account and see it in the audit log", async ({
    page,
    request,
    browser,
  }, testInfo) => {
    const device = testInfo.project.name === "desktop-chromium" ? "Desktop" : "Phone";
    const name = `Rina ${device} ${Date.now().toString(36)}`;
    const student = await newSignedOutPage(browser);
    const email = await registerAndSignIn(student, request, uniqueEmail(), name);
    await student.goto("/admin");
    await expect(student.getByRole("heading", { name: "No access" })).toBeVisible();

    await page.goto("/admin");
    await expect(page.getByRole("heading", { name: "Admin and moderation" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Audit log" })).toBeVisible();
    await expectNoSidewaysScroll(page);
    await page.getByRole("link", { name: "Users and roles" }).click();
    await page.getByLabel("Find an account").fill(name);
    await page.getByRole("button", { name: "Search" }).click();
    await expect(page).toHaveURL(`/admin/users/${encodeURIComponent(name)}`);
    const card = page.getByRole("article", { name: name });
    await expect(card.getByText(email)).toBeVisible();
    await expectNoSidewaysScroll(page);

    await card.getByRole("button", { name: `Change role of ${name}` }).click();
    await card.getByLabel(/^Moderator:/).check();
    await card.getByRole("button", { name: "Save role" }).click();
    await expect(card.getByText("Give a short reason.")).toBeVisible();
    await card.getByLabel("Reason").fill("Helps a lot in CSX210");
    await card.getByRole("button", { name: "Save role" }).click();
    await expect(page.getByRole("status").filter({ hasText: "is now a moderator" })).toBeVisible();
    await expect(card.getByText("Moderator", { exact: true })).toBeVisible();

    await student.goto("/dashboard");
    await student.getByRole("button", { name: /^Account menu/ }).click();
    await expect(student.getByRole("link", { name: "Moderation", exact: true })).toBeVisible();

    await card.getByRole("button", { name: `Suspend ${name}` }).click();
    await card.getByLabel(`Why are you suspending ${name}?`).fill("Shared other students' work");
    await card.getByRole("button", { name: "Suspend account" }).click();
    await expect(
      page.getByRole("status").filter({ hasText: "was suspended and signed out" }),
    ).toBeVisible();
    await expect(card.getByText("Suspended", { exact: true })).toBeVisible();
    await student.goto("/dashboard");
    await expect(student).toHaveURL(/\/login/);
    await student.context().close();

    await page.goto("/admin/audit");
    const entries = page
      .getByRole("region", { name: "Audit log entries" })
      .getByRole("listitem")
      .filter({ hasText: `Account: ${name}` });
    await expect(entries).toHaveCount(2);
    await expect(entries.nth(0)).toContainText("Suspended an account");
    await expect(entries.nth(0)).toContainText("Reason: Shared other students' work");
    await expect(entries.nth(1)).toContainText("Changed a role");
    await expect(entries.nth(1)).toContainText("from: student, to: moderator");
    await expect(entries.nth(1)).toContainText("Demo Admin");
    await expectNoSidewaysScroll(page);
  });

  test("admins edit semesters, professors and the overview students see", async ({
    page,
  }, testInfo) => {
    const desktop = testInfo.project.name === "desktop-chromium";
    const course = desktop
      ? { id: DEMO.mtx101.courseId, offering: DEMO.mtx101.current, name: "MTX101 Calculus I" }
      : {
          id: DEMO.bux101.courseId,
          offering: DEMO.bux101.current,
          name: "BUX101 Principles of Management",
        };
    const professor = desktop ? "Mirza Sample" : "Ana Example";

    await page.goto("/admin/catalog");
    // Newest first: the semester running now. Saving it unchanged doesn't affect other tests.
    const semester = page.getByRole("region", { name: "Semesters" }).getByRole("article").first();
    await semester.getByRole("button", { name: /^Edit/ }).click();
    await semester.getByLabel("Teaching weeks").fill("0");
    await semester.getByRole("button", { name: "Save semester" }).click();
    await expect(semester.getByText("Use 1 to 30 weeks.")).toBeVisible();
    await semester.getByLabel("Teaching weeks").fill("15");
    await semester.getByRole("button", { name: "Save semester" }).click();
    await expect(page.getByRole("status").filter({ hasText: "was saved" })).toBeVisible();
    await expectNoSidewaysScroll(page);

    await page.getByLabel("Find a course").fill(course.name.slice(0, 6));
    await page.getByRole("link", { name: course.name }).click();
    await expect(page).toHaveURL(`/admin/catalog/courses/${course.id}`);
    const current = page.getByRole("article").first();
    await current.getByLabel("Professor").selectOption({ label: professor });
    await current.getByRole("button", { name: /^Save professor/ }).click();
    await expect(page.getByRole("status")).toContainText("was saved");

    await page.getByLabel("Semester", { exact: true }).selectOption({ index: 0 });
    await page.getByRole("button", { name: "Add semester" }).click();
    await expect(page.getByRole("status")).toContainText("is now listed in");
    await expect(page.getByRole("article")).toHaveCount(2);
    await expect(page.getByText("The course is already listed in every semester.")).toBeVisible();
    await expectNoSidewaysScroll(page);

    await page
      .getByRole("article")
      .first()
      .getByRole("link", { name: /^Add overview/ })
      .click();
    await expect(page.getByRole("heading", { name: "Course overview" })).toBeVisible();
    const assessment = page.getByRole("region", { name: "Assessment" });
    await assessment.getByLabel("Assessment text").fill("Final exam: 60\nHomework: 50");
    await page.getByRole("button", { name: "Save overview" }).click();
    await expect(assessment.getByText(/^Say where this comes from/)).toBeVisible();
    await assessment.getByLabel("Source note").fill("Course syllabus (fictional)");
    await page.getByRole("button", { name: "Save overview" }).click();
    await expect(
      assessment.getByText("The weights add up to 110%. They can't be more than 100%."),
    ).toBeVisible();
    await assessment.getByLabel("Assessment text").fill("Final exam: 60\nHomework: 40");
    const advice = page.getByRole("region", { name: "Advice" });
    await advice.getByLabel("Advice text").fill("Do the weekly problem sets.");
    await advice.getByLabel(/^From students/).check();
    await advice.getByLabel("Source note").fill("Reported by students (fictional)");
    await page.getByRole("button", { name: "Save overview" }).click();
    await expect(page.getByRole("status")).toContainText("The overview was saved.");
    await expectNoSidewaysScroll(page);

    await page.getByRole("link", { name: "See the overview" }).click();
    await expect(page).toHaveURL(`/courses/${course.id}/qa/${course.offering}`);
    await expect(page.getByText(`Taught by ${professor}`)).toBeVisible();
    await expect(page.getByText("Homework")).toBeVisible();
    await expect(page.getByText("Do the weekly problem sets.")).toBeVisible();
  });
});
