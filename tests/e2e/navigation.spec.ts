import { expect, test } from "@playwright/test";
import { devSignIn, signOut } from "./helpers";

test("the header has Home and Courses and highlights the current one", async ({ page }) => {
  await devSignIn(page, /^Demo Student/);
  const nav = page.getByRole("navigation", { name: "Main" });

  await expect(nav.getByRole("link")).toHaveText(["Home", "Courses", "Top Contributors"]);
  await expect(nav.getByRole("link", { name: "Home" })).toHaveAttribute("aria-current", "page");

  await nav.getByRole("link", { name: "Courses" }).click();
  await expect(page).toHaveURL(/\/courses$/);
  await expect(page.getByRole("heading", { level: 1, name: "Courses" })).toBeVisible();
  await expect(nav.getByRole("link", { name: "Courses" })).toHaveAttribute("aria-current", "page");

  // Pages inside a course belong to Courses, whichever section they show.
  for (const path of ["/courses/crs_csx101/notes", "/courses/crs_csx101/qa"]) {
    await page.goto(path);
    await expect(nav.getByRole("link", { name: "Courses" })).toHaveAttribute(
      "aria-current",
      "true",
    );
  }
  await page
    .getByRole("navigation", { name: "Breadcrumb" })
    .getByRole("link", { name: "Courses" })
    .click();
  await expect(page).toHaveURL(/\/courses$/);
});

test("Home lists the courses the student follows (D-40)", async ({ page }) => {
  await devSignIn(page, /^Demo Student/); // follows CSX 101, EEX 201, MTX 101 and PHX 101
  const yourCourses = page.getByRole("region", { name: "Your courses" });
  await expect(yourCourses).toContainText("4 courses you follow");
  await expect(
    yourCourses.getByRole("link", { name: "Study notes for CSX 101 Introduction to Programming" }),
  ).toBeVisible();
  await expect(yourCourses.getByText("CSX 305")).toHaveCount(0); // in their program, not followed
  await yourCourses
    .getByRole("link", { name: "Course Q&A for CSX 101 Introduction to Programming" })
    .click();
  await expect(page).toHaveURL(/\/courses\/crs_csx101\/qa/);
});

test("the old Study Notes and Course Q&A lists redirect to Courses", async ({ page }) => {
  await devSignIn(page, /^Demo Student/);
  await page.goto("/notes?q=csx");
  await expect(page).toHaveURL(/\/courses\?q=csx$/);
  await page.goto("/qa");
  await expect(page).toHaveURL(/\/courses$/);
});

test("the logo always returns to the dashboard", async ({ page }) => {
  await devSignIn(page, /^Demo Student/);
  await page.goto("/courses");
  await page.getByRole("link", { name: "FENSpace, go to your dashboard" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
});

test("students cannot open admin tools; moderators see only what they may use", async ({
  page,
}) => {
  await devSignIn(page, /^Demo Student/);
  await page.goto("/admin");
  await expect(page.getByText("You don't have access to this area")).toBeVisible();
  await page.getByRole("button", { name: /Account menu for/ }).click();
  await expect(page.getByRole("menuitem", { name: "Profile" })).toBeVisible();
  await expect(page.getByRole("menuitem", { name: /Admin/ })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toBeHidden();
  await signOut(page);

  await devSignIn(page, /^Demo Moderator/);
  await page.goto("/admin");
  await expect(page.getByRole("heading", { name: "Moderation queue" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Users & roles" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Audit log" })).toHaveCount(0);
  await signOut(page);

  await devSignIn(page, /^Demo Admin/);
  await page.goto("/admin");
  await expect(page.getByRole("heading", { name: "Users & roles" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Audit log" })).toBeVisible();
});

test("signed-in visitors on the landing page get a dashboard shortcut", async ({ page }) => {
  await devSignIn(page, /^Demo Business Student/);
  await page.goto("/");
  await page.getByRole("link", { name: "Open dashboard" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Welcome, Demo" })).toBeVisible();
});
