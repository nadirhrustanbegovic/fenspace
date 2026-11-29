import { expect, test } from "@playwright/test";
import { devSignIn, signOut } from "./helpers";

test("the header shows every core section and highlights the current one", async ({ page }) => {
  await devSignIn(page, /^Demo Student/);
  const nav = page.getByRole("navigation", { name: "Main" });

  for (const label of ["Home", "Study Notes", "Course Q&A", "My Courses"]) {
    await expect(nav.getByRole("link", { name: label })).toBeVisible();
  }
  await expect(nav.getByRole("link", { name: "Home" })).toHaveAttribute("aria-current", "page");

  await nav.getByRole("link", { name: "Study Notes" }).click();
  await expect(page).toHaveURL(/\/notes$/);
  await expect(page.getByRole("heading", { level: 1, name: "Study Notes" })).toBeVisible();
  await expect(nav.getByRole("link", { name: "Study Notes" })).toHaveAttribute(
    "aria-current",
    "page",
  );

  await nav.getByRole("link", { name: "Course Q&A" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Course Q&A" })).toBeVisible();
});

test("the logo always returns to the dashboard", async ({ page }) => {
  await devSignIn(page, /^Demo Student/);
  await page.goto("/qa");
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
  await expect(page.getByRole("heading", { name: "Roles" })).toHaveCount(0);
  await signOut(page);

  await devSignIn(page, /^Demo Admin/);
  await page.goto("/admin");
  await expect(page.getByRole("heading", { name: "Roles" })).toBeVisible();
});

test("signed-in visitors on the landing page get a dashboard shortcut", async ({ page }) => {
  await devSignIn(page, /^Demo Business Student/);
  await page.goto("/");
  await page.getByRole("link", { name: "Open dashboard" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Welcome, Demo" })).toBeVisible();
});
