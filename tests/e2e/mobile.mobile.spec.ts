import { expect, test } from "@playwright/test";
import { devSignIn, signOut } from "./helpers";

test("core features stay one tap away on a phone", async ({ page }) => {
  await devSignIn(page, /^Demo Student/);

  const tabBar = page.getByRole("navigation", { name: "Main" });
  await expect(tabBar).toHaveCount(1); // the desktop navigation is hidden
  for (const label of ["Home", "Notes", "Q&A", "Courses"]) {
    await expect(tabBar.getByRole("link", { name: label })).toBeVisible();
  }

  await tabBar.getByRole("link", { name: "Notes" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Study Notes" })).toBeVisible();
  await expect(tabBar.getByRole("link", { name: "Notes" })).toHaveAttribute("aria-current", "page");

  await tabBar.getByRole("link", { name: "Q&A" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Course Q&A" })).toBeVisible();
});

test("logging out works from the phone header", async ({ page }) => {
  await devSignIn(page, /^Demo Student/);
  await signOut(page);
  await page.goto("/dashboard");
  await expect(page).toHaveURL("/login?next=%2Fdashboard");
});

test("signed-in pages never scroll sideways", async ({ page }) => {
  await devSignIn(page, /^Demo Student/);
  for (const path of [
    "/courses/crs_csx101/notes",
    "/courses/crs_csx101/notes/3",
    "/courses/crs_csx101/qa",
    "/courses/crs_csx101/qa?tab=faq",
    "/courses/crs_csx101/qa?tab=discussion",
    "/questions/q_c101_python",
  ]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow, `horizontal overflow on ${path}`).toBeLessThanOrEqual(0);
  }
});

test("the page never scrolls sideways", async ({ page }) => {
  for (const path of ["/", "/register", "/login"]) {
    await page.goto(path);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow, `horizontal overflow on ${path}`).toBeLessThanOrEqual(0);
  }
});
