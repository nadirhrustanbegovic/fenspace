import { expect, test, type Page } from "@playwright/test";

async function expectNoSidewaysScroll(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBe(0);
}

test("the landing page introduces FENSpace and names the allowed email domain", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page).toHaveTitle("FENSpace · Study notes and course Q&A for IUS students");
  await expect(
    page.getByRole("heading", {
      level: 1,
      name: "Course notes and answers, organized week by week.",
    }),
  ).toBeVisible();
  // The domain comes from GET /api/public-config, through the Vite proxy.
  await expect(
    page.getByText("Free for IUS students with a @student.ius.edu.ba email address."),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "Create your account" })).toHaveAttribute(
    "href",
    "/register",
  );
  await expect(
    page.getByRole("navigation", { name: "Account" }).getByRole("link", { name: "Log in" }),
  ).toHaveAttribute("href", "/login");
  await expectNoSidewaysScroll(page);
});

test("the theme switch turns on dark mode and remembers it", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("html")).not.toHaveAttribute("data-theme", "dark");
  await page.getByRole("button", { name: "Switch to dark theme" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.getByRole("button", { name: "Switch to light theme" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
});

test("the footer links to the community guidelines", async ({ page }) => {
  await page.goto("/");
  await page
    .getByRole("navigation", { name: "Footer" })
    .getByRole("link", { name: "Community guidelines" })
    .click();
  await expect(page).toHaveURL("/guidelines");
  await expect(page).toHaveTitle("Community guidelines · FENSpace");
  await expect(
    page.getByRole("heading", { level: 2, name: "Protect academic integrity" }),
  ).toBeVisible();
  await expectNoSidewaysScroll(page);
});

test("an unknown address shows a not-found page with a way back", async ({ page }) => {
  await page.goto("/no-such-page");
  await expect(page.getByRole("heading", { level: 1, name: "Page not found" })).toBeVisible();
  await page.getByRole("link", { name: "Go to the home page" }).click();
  await expect(page).toHaveURL("/");
});

test("the skip link moves keyboard users to the main content", async ({ page }) => {
  await page.goto("/");
  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: "Skip to main content" });
  await expect(skip).toBeFocused();
  await expect(skip).toHaveAttribute("href", "#main-content");
});
