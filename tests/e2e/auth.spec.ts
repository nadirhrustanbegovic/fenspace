import { expect, test } from "@playwright/test";
import {
  confirmSignIn,
  fillRegistration,
  openEmailLink,
  register,
  signOut,
  uniqueEmail,
} from "./helpers";

test("a student registers, confirms their email, stays signed in and logs out", async ({
  page,
}) => {
  const email = uniqueEmail("register");
  await register(page, { displayName: "Lejla Testić", email });
  await expect(page.getByRole("heading", { name: "Check your inbox" })).toBeVisible();

  await openEmailLink(page, email);
  await confirmSignIn(page);
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByRole("heading", { level: 1, name: "Welcome, Lejla" })).toBeVisible();

  // The session survives a full reload.
  await page.reload();
  await expect(page.getByRole("heading", { level: 1, name: "Welcome, Lejla" })).toBeVisible();

  // Profile shows the student's own details; the email is marked private.
  await page.goto("/profile");
  await expect(
    page.getByRole("region", { name: "Profile summary" }).getByText("Computer Engineering"),
  ).toBeVisible();
  await expect(page.getByText(email)).toBeVisible();
  await expect(page.getByText("Only you can see this.")).toBeVisible();

  await signOut(page);
  await expect(page.getByText("You're signed out.")).toBeVisible();
  await page.goto("/dashboard");
  await expect(page).toHaveURL("/login?next=%2Fdashboard");
});

test("registration explains invalid input and keeps what was typed", async ({ page }) => {
  await fillRegistration(page, { displayName: "Kenan", email: "kenan@gmail.com" });
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(
    page.getByText("Use your IUS student email ending in @student.ius.edu.ba."),
  ).toBeVisible();
  await expect(page.getByLabel("IUS student email")).toHaveValue("kenan@gmail.com");
  await expect(page.getByLabel("Display name")).toHaveValue("Kenan");
  await expect(page.getByLabel("IUS student email")).toHaveAttribute("aria-invalid", "true");

  await page.getByLabel("IUS student email").fill("kenan+alt@student.ius.edu.ba");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByText('Use your plain student address, without a "+" tag.')).toBeVisible();
});

test("registration requires accepting the community guidelines", async ({ page }) => {
  await page.goto("/register");
  await page.getByLabel("Display name").fill("Sara");
  await page.getByLabel("IUS student email").fill(uniqueEmail("guidelines"));
  await page.getByLabel("Study program").selectOption({ label: "Economics" });
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByText("Please accept the community guidelines to continue.")).toBeVisible();
});

test("a sign-in link can only be used once", async ({ page }) => {
  const email = uniqueEmail("once");
  await register(page, { displayName: "Once Only", email });
  const href = await openEmailLink(page, email);
  await confirmSignIn(page);
  await expect(page).toHaveURL(/\/dashboard$/);

  await page.goto(href);
  await expect(
    page.getByText("This link is invalid, has expired or was already used."),
  ).toBeVisible();
});

test("login returns the student to the page they asked for", async ({ page }) => {
  const email = uniqueEmail("next");
  await register(page, { displayName: "Return Path", email });
  await openEmailLink(page, email);
  await confirmSignIn(page);
  await signOut(page);

  await page.goto("/profile");
  await expect(page).toHaveURL("/login?next=%2Fprofile");
  await page.getByLabel("IUS student email").fill(email);
  await page.getByRole("button", { name: "Email me a sign-in link" }).click();
  await expect(page).toHaveURL(/\/check-email$/);

  await openEmailLink(page, email);
  await confirmSignIn(page);
  await expect(page).toHaveURL(/\/profile$/);
});

test("login does not reveal whether an address has an account", async ({ page }) => {
  const email = uniqueEmail("unknown");
  await page.goto("/login");
  await page.getByLabel("IUS student email").fill(email);
  await page.getByRole("button", { name: "Email me a sign-in link" }).click();
  await expect(page).toHaveURL(/\/check-email$/);
  await expect(page.getByText("If that address can use FENSpace")).toBeVisible();

  await page.goto("/dev/mailbox");
  const message = page.getByRole("article").filter({ hasText: `To ${email}` });
  await expect(message.getByRole("heading", { name: "FENSpace sign-in request" })).toBeVisible();
  await expect(message.getByRole("link", { name: "Open link" })).toHaveAttribute(
    "href",
    /\/register$/,
  );
});
