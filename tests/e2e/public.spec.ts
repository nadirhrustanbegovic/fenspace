import { expect, test } from "@playwright/test";

test("landing page introduces both features and links to sign-up and login", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("organized week by week");
  await expect(page.getByRole("heading", { name: "Weekly study notes" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Course Q&A" })).toBeVisible();
  await expect(page.getByText("@student.ius.edu.ba").first()).toBeVisible();

  const accountNav = page.getByRole("navigation", { name: "Account" });
  await expect(accountNav.getByRole("link", { name: "Log in" })).toHaveAttribute("href", "/login");
  await expect(accountNav.getByRole("link", { name: "Get started" })).toHaveAttribute(
    "href",
    "/register",
  );
});

test("mock mode is clearly labeled on every page", async ({ page }) => {
  for (const path of ["/", "/login", "/register"]) {
    await page.goto(path);
    await expect(page.getByRole("complementary", { name: "Development mode" })).toContainText(
      "All data is fictional",
    );
  }
});

test("the community guidelines are public", async ({ page }) => {
  await page.goto("/guidelines");
  await expect(page.getByRole("heading", { name: "Community guidelines" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Protect academic integrity" })).toBeVisible();
});

for (const path of ["/dashboard", "/notes", "/qa", "/courses", "/profile", "/admin"]) {
  test(`visitors are sent from ${path} to the login page`, async ({ page }) => {
    await page.goto(path);
    await expect(page).toHaveURL(`/login?next=${encodeURIComponent(path)}`);
    await expect(page.getByRole("heading", { name: "Log in to FENSpace" })).toBeVisible();
  });
}

test("an invalid session cookie does not grant access", async ({ page, context, baseURL }) => {
  await context.addCookies([
    { name: "fenspace_session", value: "x".repeat(43), url: baseURL ?? "http://localhost:3100" },
  ]);
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login\?reason=expired$/);
  await expect(page.getByText("Your session has ended.")).toBeVisible();
});

test("unknown pages show a helpful 404", async ({ page }) => {
  const response = await page.goto("/this-page-does-not-exist");
  expect(response?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
});
