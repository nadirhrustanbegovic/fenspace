import os from "node:os";
import path from "node:path";
import { expect, type APIRequestContext, type Browser, type Page } from "@playwright/test";

export const DOMAIN = "student.ius.edu.ba";

/** The demo moderator's signed-in session, saved by moderator.setup.ts for all tests. */
export const MODERATOR_STATE = path.join(os.tmpdir(), "fenspace-e2e-moderator.json");

/** The demo admin's signed-in session, saved by moderator.setup.ts too. */
export const ADMIN_STATE = path.join(os.tmpdir(), "fenspace-e2e-admin.json");

let counter = 0;
/** A fresh address for each test: all tests share one in-memory database. */
export function uniqueEmail(prefix = "e2e"): string {
  counter++;
  return `${prefix}.${Date.now().toString(36)}${counter}${Math.floor(Math.random() * 1000)}@${DOMAIN}`;
}

type Message = { id: number; to: string; subject: string; link: string | null };

/** The newest email to an address, read from the dev mailbox API. */
export async function latestEmail(request: APIRequestContext, to: string): Promise<Message> {
  let found: Message | undefined;
  await expect(async () => {
    const res = await request.get("/api/dev/mailbox");
    const body = (await res.json()) as { messages: Message[] };
    found = body.messages.find((message) => message.to === to);
    expect(found).toBeDefined();
  }).toPass({ timeout: 5000 });
  return found as Message;
}

export async function expectNoSidewaysScroll(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBe(0);
}

/** Fills in and sends the registration form. */
export async function submitRegistration(page: Page, email: string, displayName = "Lena Sample") {
  await page.goto("/register");
  await page.getByLabel("Display name").fill(displayName);
  await page.getByLabel("IUS student email").fill(email);
  await page.getByLabel("Study program").selectOption({ label: "Computer Engineering" });
  await page.getByLabel("Year of study (optional)").selectOption({ label: "3rd year" });
  await page.getByLabel(/I agree to follow the/).check();
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: "Check your inbox" })).toBeVisible();
}

/** Opens the newest emailed link and presses Continue. */
export async function confirmLatestLink(page: Page, request: APIRequestContext, email: string) {
  const message = await latestEmail(request, email);
  expect(message.link).toMatch(/\/verify\//);
  await page.goto(message.link as string);
  await page.getByRole("button", { name: "Continue to FENSpace" }).click();
}

/** Registers a new account and signs in with it. Ends on Home. */
export async function registerAndSignIn(
  page: Page,
  request: APIRequestContext,
  email = uniqueEmail(),
  displayName = "Lena Sample",
) {
  await submitRegistration(page, email, displayName);
  await confirmLatestLink(page, request, email);
  await expect(page).toHaveURL("/dashboard");
  return email;
}

/**
 * A second, signed-out browser for another student in the same test. It starts with no saved
 * session on purpose: browser.newContext() otherwise copies test.use({ storageState }), and
 * signing in there would end the shared moderator session ("replaces any session this browser
 * already had").
 */
export async function newSignedOutPage(browser: Browser): Promise<Page> {
  const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  return context.newPage();
}

/** Signs in with an existing account, for example demo.admin. */
export async function signIn(page: Page, request: APIRequestContext, email: string) {
  await page.goto("/login");
  await page.getByLabel("IUS student email").fill(email);
  await page.getByRole("button", { name: "Email me a sign-in link" }).click();
  await expect(page.getByRole("heading", { name: "Check your inbox" })).toBeVisible();
  await confirmLatestLink(page, request, email);
}

/** A small but valid PDF file for upload tests. */
export function samplePdf(text = "Sample notes"): Buffer {
  return Buffer.from(
    `%PDF-1.4\n1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n% ${text}\n%%EOF\n`,
    "latin1",
  );
}

/** The fictional demo catalog (backend/src/demo-seed.ts). */
export const DEMO = {
  csx101: { courseId: 1, current: 1, past: 2 },
  csx210: { courseId: 2, current: 3 },
  mtx101: { courseId: 3, current: 4 },
  eex201: { courseId: 4, current: 5 },
  bux101: { courseId: 5, current: 6 },
  csx499: { courseId: 6 },
};

/** Shares a note through the API as the student signed in on the page. Returns its ID. */
export async function shareNote(
  page: Page,
  input: { offeringId: number; weekNumber: number; title: string },
): Promise<number> {
  const upload = await page.request.post("/api/uploads?name=notes.pdf", {
    data: samplePdf(input.title),
    headers: { "Content-Type": "application/pdf" },
  });
  expect(upload.status()).toBe(201);
  const uploaded = (await upload.json()) as { upload: { id: number } };
  const created = await page.request.post("/api/notes", {
    data: {
      offeringId: input.offeringId,
      weekNumber: input.weekNumber,
      title: input.title,
      description: "",
      confirmRights: true,
      uploadId: uploaded.upload.id,
    },
  });
  expect(created.status()).toBe(201);
  return ((await created.json()) as { noteId: number }).noteId;
}

/**
 * A title no other test (or parallel run) uses. Desktop and phone run the same test in
 * different worker processes at nearly the same moment, each with its own counter, so the
 * process ID keeps their titles apart.
 */
export function uniqueTitle(prefix: string): string {
  counter++;
  return `${prefix} ${Date.now().toString(36)}${process.pid.toString(36)}${counter}`;
}

/** Asks a discussion question through the API as the student signed in on the page. */
export async function askQuestion(
  page: Page,
  input: { courseId: number; title: string; details?: string },
): Promise<number> {
  const res = await page.request.post(`/api/courses/${input.courseId}/questions`, {
    data: { title: input.title, details: input.details ?? "", offeringId: null },
  });
  expect(res.status()).toBe(201);
  return ((await res.json()) as { questionId: number }).questionId;
}

/** Answers a question through the API as the student signed in on the page. */
export async function answerQuestion(
  page: Page,
  questionId: number,
  body: string,
): Promise<number> {
  const res = await page.request.post(`/api/questions/${questionId}/answers`, {
    data: { body: body, offeringId: null },
  });
  expect(res.status()).toBe(201);
  return ((await res.json()) as { answerId: number }).answerId;
}
