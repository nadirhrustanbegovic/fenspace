import { expect, type Locator, type Page } from "@playwright/test";

/** Unique fictional student address, so parallel tests never share accounts or rate limits. */
export function uniqueEmail(prefix: string): string {
  const suffix = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
  return `e2e.${prefix}.${suffix}@student.ius.edu.ba`;
}

export async function fillRegistration(
  page: Page,
  {
    displayName,
    email,
    program = "Computer Engineering",
  }: { displayName: string; email: string; program?: string },
) {
  await page.goto("/register");
  await page.getByLabel("Display name").fill(displayName);
  await page.getByLabel("IUS student email").fill(email);
  await page.getByLabel("Study program").selectOption({ label: program });
  await page.getByLabel(/I agree to follow the/).check();
}

export async function register(page: Page, details: { displayName: string; email: string }) {
  await fillRegistration(page, details);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/check-email$/);
}

/** Opens the newest email to `email` in the dev mailbox and follows its link. */
export async function openEmailLink(page: Page, email: string): Promise<string> {
  await page.goto("/dev/mailbox");
  const message = page
    .getByRole("article")
    .filter({ hasText: `To ${email}` })
    .first();
  await expect(message).toBeVisible();
  const link = message.getByRole("link", { name: "Open link" });
  const href = await link.getAttribute("href");
  await link.click();
  return href ?? "";
}

export async function confirmSignIn(page: Page) {
  await expect(page).toHaveURL(/\/verify\?token=/);
  await page.getByRole("button", { name: "Continue to FENSpace" }).click();
  await expect(page).not.toHaveURL(/\/verify/);
  // Wait until the signed-in header has streamed in.
  await expect(page.getByRole("button", { name: /Account menu for/ })).toBeVisible();
}

/** Opens a dialog, retrying if the first click lands before the page has hydrated. */
export async function openDialog(trigger: Locator, dialog: Locator) {
  await expect(async () => {
    if (!(await dialog.isVisible())) await trigger.click();
    await expect(dialog).toBeVisible({ timeout: 1_000 });
  }).toPass({ timeout: 10_000 });
}

/** Registers a brand-new student and signs in, so tests never share vote or upload state. */
export async function registerAndSignIn(page: Page, displayName: string): Promise<string> {
  const email = uniqueEmail(displayName.toLowerCase().replace(/[^a-z]/g, ""));
  await register(page, { displayName, email });
  await openEmailLink(page, email);
  await confirmSignIn(page);
  return email;
}

export async function devSignIn(page: Page, name: RegExp) {
  await page.goto("/login");
  await page.getByRole("button", { name }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
}

export async function signOut(page: Page) {
  const trigger = page.getByRole("button", { name: /Account menu for/ });
  const logOut = page.getByRole("menuitem", { name: "Log out" });
  // A click that lands before the menu has hydrated is ignored; retry like a user would.
  await expect(page.getByRole("menu")).toBeHidden();
  await expect(async () => {
    await trigger.click();
    await expect(logOut).toBeVisible({ timeout: 1_000 });
  }).toPass({ timeout: 10_000 });
  await logOut.click();
  await expect(page).toHaveURL(/\/login\?signedOut=1$/);
}
