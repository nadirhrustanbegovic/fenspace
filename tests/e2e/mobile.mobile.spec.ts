import { expect, test, type Page } from "@playwright/test";
import { devSignIn, signOut } from "./helpers";

test("core features stay one tap away on a phone", async ({ page }) => {
  await devSignIn(page, /^Demo Student/);

  const tabBar = page.getByRole("navigation", { name: "Main" });
  await expect(tabBar).toHaveCount(1); // the desktop navigation is hidden
  await expect(tabBar.getByRole("link")).toHaveText(["Home", "Courses", "Top"]);

  await tabBar.getByRole("link", { name: "Courses" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Courses" })).toBeVisible();
  await expect(tabBar.getByRole("link", { name: "Courses" })).toHaveAttribute(
    "aria-current",
    "page",
  );

  // Notes and Q&A are one tap away from Home.
  await tabBar.getByRole("link", { name: "Home" }).click();
  await page
    .getByRole("link", { name: "Study notes for CSX 101 Introduction to Programming" })
    .click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Introduction to Programming" }),
  ).toBeVisible();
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
    "/contributors",
    "/contributors?period=all",
    "/dashboard",
    "/profile",
    "/search?q=recursion",
    "/search?q=study%20group",
  ]) {
    await expectNoSidewaysScroll(page, path);
  }
  // A public profile, opened from the leaderboard.
  await page.goto("/contributors?period=all");
  await page.getByRole("list", { name: "Top three" }).getByRole("link").first().click();
  await expect(page).toHaveURL(/\/people\/[a-f0-9]{16}$/);
  await expectNoSidewaysScroll(page, page.url());
});

test("admin pages never scroll sideways", async ({ page }) => {
  await devSignIn(page, /^Demo Admin/);
  for (const path of [
    "/admin",
    "/admin/moderation",
    "/admin/moderation?tab=hidden",
    "/admin/moderation?tab=closed",
    "/admin/users?q=demo",
    "/admin/audit",
    "/admin/catalog?q=csx",
    "/admin/catalog/courses/crs_csx101",
    "/admin/catalog/offerings/off_csx101_2026_27_fall/overview",
  ]) {
    await expectNoSidewaysScroll(page, path);
  }
});

async function expectNoSidewaysScroll(page: Page, path: string) {
  if (page.url() !== new URL(path, page.url()).href) await page.goto(path);
  await expect(page.getByRole("heading", { level: 1 })).toBeAttached();
  await expect(page.locator("main [data-slot=skeleton]")).toHaveCount(0);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow, `horizontal overflow on ${path}`).toBeLessThanOrEqual(0);
}

test("the page never scrolls sideways", async ({ page }) => {
  for (const path of ["/", "/register", "/login"]) {
    await page.goto(path);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow, `horizontal overflow on ${path}`).toBeLessThanOrEqual(0);
  }
});
