import { expect, test } from "@playwright/test";
import {
  DOMAIN,
  confirmLatestLink,
  expectNoSidewaysScroll,
  latestEmail,
  registerAndSignIn,
  signIn,
  submitRegistration,
  uniqueEmail,
} from "./helpers.ts";

test("a new student registers, confirms the emailed link from the dev mailbox and lands on Home", async ({
  page,
}) => {
  const email = uniqueEmail("lena");
  await submitRegistration(page, email, "Lena Hodžić");

  await page.getByRole("link", { name: "Open dev mailbox" }).click();
  const message = page.getByRole("article").filter({ hasText: `To ${email}` });
  await expect(
    message.getByRole("heading", { name: "Confirm your FENSpace account" }),
  ).toBeVisible();
  await message.getByRole("link", { name: "Open link" }).click();

  await expect(page.getByRole("heading", { name: "Confirm sign-in" })).toBeVisible();
  await page.getByRole("button", { name: "Continue to FENSpace" }).click();

  await expect(page).toHaveURL("/dashboard");
  await expect(page).toHaveTitle("Home · FENSpace");
  await expect(page.getByRole("heading", { level: 1, name: "Welcome back, Lena" })).toBeVisible();
  await expect(page.getByText("Computer Engineering · 3rd year")).toBeVisible();
  await expect(
    page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Home" }),
  ).toHaveAttribute("aria-current", "page");
});

test("the account menu shows who is signed in, and logging out ends the session", async ({
  page,
  request,
}) => {
  const email = await registerAndSignIn(page, request, uniqueEmail(), "Omar Example");

  const menuButton = page.getByRole("button", { name: "Account menu for Omar Example" });
  // The student's animal avatar (D-39), picked from their profile ID.
  await expect(menuButton.locator("img").first()).toHaveAttribute(
    "src",
    /^\/avatars\/[a-z]+\.svg$/,
  );
  await menuButton.click();
  await expect(menuButton).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByText(email)).toBeVisible();
  await expect(page.getByText("Student", { exact: true })).toBeVisible();

  // Escape closes the menu.
  await page.keyboard.press("Escape");
  await expect(menuButton).toHaveAttribute("aria-expanded", "false");

  await menuButton.click();
  await page.getByRole("button", { name: "Log out" }).click();
  await expect(page).toHaveURL("/login");
  await expect(page.getByRole("status")).toHaveText("You've been logged out.");

  await page.goto("/dashboard");
  await expect(page).toHaveURL("/login");
});

test("a signed-out visitor is sent to log in, then back to the page they wanted", async ({
  page,
  request,
}) => {
  await page.goto("/contributors");
  await expect(page).toHaveURL("/login");

  const email = `demo.student@${DOMAIN}`;
  await page.getByLabel("IUS student email").fill(email);
  await page.getByRole("button", { name: "Email me a sign-in link" }).click();
  await expect(page.getByRole("heading", { name: "Check your inbox" })).toBeVisible();
  await confirmLatestLink(page, request, email);

  await expect(page).toHaveURL("/contributors");
  await expect(
    page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Top Contributors" }),
  ).toHaveAttribute("aria-current", "page");
});

test("the registration form explains what is missing and puts the cursor on the first problem", async ({
  page,
}) => {
  await page.goto("/register");
  await page.getByRole("button", { name: "Create account" }).click();

  await expect(page.getByRole("alert")).toHaveText("Please fix the highlighted fields.");
  await expect(page.getByText("Enter a display name.")).toBeVisible();
  await expect(page.getByText("Enter your IUS student email.")).toBeVisible();
  await expect(page.getByText("Choose your study program.")).toBeVisible();
  await expect(page.getByText("Please accept the community guidelines to continue.")).toBeVisible();
  await expect(page.getByLabel("Display name")).toBeFocused();
  await expect(page.getByLabel("Display name")).toHaveAttribute("aria-invalid", "true");
});

test("only student addresses can register, and the server's message appears under the field", async ({
  page,
}) => {
  await page.goto("/register");
  await page.getByLabel("Display name").fill("Lena Sample");
  await page.getByLabel("IUS student email").fill("lena@gmail.com");
  await page.getByLabel("Study program").selectOption({ label: "Computer Engineering" });
  await page.getByLabel(/I agree to follow the/).check();
  await page.getByRole("button", { name: "Create account" }).click();

  await expect(page.getByText(`Use your IUS student email ending in @${DOMAIN}.`)).toBeVisible();
  await expect(page.getByLabel("IUS student email")).toBeFocused();
  // What was typed is kept.
  await expect(page.getByLabel("Display name")).toHaveValue("Lena Sample");
});

test("logging in with an address that has no account doesn't reveal that", async ({
  page,
  request,
}) => {
  const email = uniqueEmail("nobody");
  await page.goto("/login");
  await page.getByLabel("IUS student email").fill(email);
  await page.getByRole("button", { name: "Email me a sign-in link" }).click();
  await expect(page.getByRole("heading", { name: "Check your inbox" })).toBeVisible();
  expect((await latestEmail(request, email)).subject).toBe("FENSpace sign-in request");
});

test("a used or broken link can't sign anyone in", async ({ page, request }) => {
  const email = await registerAndSignIn(page, request);
  const used = (await latestEmail(request, email)).link as string;

  await page.goto(used);
  await expect(
    page.getByText("This link is invalid, has expired or was already used."),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Continue to FENSpace" })).toHaveCount(0);

  await page.goto("/verify/not-a-real-token");
  await page.getByRole("link", { name: "Request a new sign-in link" }).click();
  await expect(page).toHaveURL("/login");
});

test("signed-in students see who they are on the login page and in the public header", async ({
  page,
}) => {
  await signIn(page, page.request, `demo.moderator@${DOMAIN}`);
  await expect(page).toHaveURL("/dashboard");

  await page.goto("/login");
  await expect(page.getByText("You're already signed in as Demo Moderator.")).toBeVisible();

  await page.goto("/");
  await page.getByRole("link", { name: "Open dashboard" }).click();
  await expect(page).toHaveURL("/dashboard");
  await page.getByRole("button", { name: "Account menu for Demo Moderator" }).click();
  await expect(page.getByText("Moderator", { exact: true })).toBeVisible();
});

test("the sign-in pages and Home fit a phone screen", async ({ page, request }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  const paths = ["/register", "/login", "/check-email", "/dev/mailbox"];
  for (let i = 0; i < paths.length; i++) {
    await page.goto(paths[i]);
    await expectNoSidewaysScroll(page);
  }
  await registerAndSignIn(page, request);
  await page.getByRole("button", { name: /Account menu for/ }).click();
  await expectNoSidewaysScroll(page);
});
