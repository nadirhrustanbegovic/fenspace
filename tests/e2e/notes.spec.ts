import { expect, test } from "@playwright/test";
import { devSignIn, registerAndSignIn } from "./helpers";

const SAMPLE_PDF = Buffer.from(
  "%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\ntrailer << /Root 1 0 R >>\n%%EOF\n",
);

test("students find a course and see the top note for every week", async ({ page }) => {
  await devSignIn(page, /^Demo Business Student/);
  await page.goto("/courses");
  await page.getByLabel("Search courses").fill("csx 1");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect(page).toHaveURL(/\/courses\?q=csx\+1/);
  await expect(page.getByText("1 course matching “csx 1”")).toBeVisible();

  await page
    .getByRole("link", { name: "Study notes for CSX 101 Introduction to Programming" })
    .click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Introduction to Programming" }),
  ).toBeVisible();
  await expect(page.getByText("Dr. Ada Example, Prof. Alan Sample · Fall 2026/27")).toBeVisible();

  const week3 = page.getByRole("article", { name: "Week 3", exact: true });
  await expect(week3).toContainText("Top note");
  await expect(week3).toContainText("Loops and conditionals summary");
  await expect(week3.getByRole("link", { name: /View all 3 submissions/ })).toBeVisible();

  const week2 = page.getByRole("article", { name: "Week 2", exact: true });
  await expect(week2).toContainText("Type conversion examples"); // newer note wins the 4-4 tie

  const week6 = page.getByRole("article", { name: "Week 6", exact: true });
  await expect(week6).toContainText("No notes for this week yet.");

  // The header's Notes/Q&A switch keeps the course and semester.
  await page
    .getByRole("navigation", { name: "Course sections" })
    .getByRole("link", { name: "Course Q&A" })
    .click();
  await expect(page).toHaveURL(/\/courses\/crs_csx101\/qa\?offering=off_csx101_2026_27_fall$/);
  await expect(
    page.getByRole("heading", { level: 1, name: "Introduction to Programming" }),
  ).toBeVisible();
});

test("past semesters stay available and clearly labeled", async ({ page }) => {
  await devSignIn(page, /^Demo Business Student/);
  await page.goto("/courses/crs_csx101/notes");
  await page
    .getByRole("navigation", { name: "Semester" })
    .getByRole("link", { name: /Fall 2025\/26/ })
    .click();
  await expect(page.getByText("You're viewing Fall 2025/26, a past semester.")).toBeVisible();
  await expect(page.getByRole("article", { name: "Week 1", exact: true })).toContainText(
    "Intro lecture summary",
  );
});

test("all submissions for a week can be sorted by votes or date", async ({ page }) => {
  await devSignIn(page, /^Demo Business Student/);
  await page.goto("/courses/crs_csx101/notes/3");
  const titles = page.getByRole("list").last().getByRole("heading", { level: 3 });
  await expect(titles.first()).toHaveText("Loops and conditionals summary");

  await page.getByRole("link", { name: "Newest" }).click();
  await expect(page).toHaveURL(/sort=new/);
  await expect(titles.first()).toHaveText("Handwritten notes (scanned)");
});

test("an upvote toggles, persists and is counted once", async ({ page }) => {
  await registerAndSignIn(page, "Vera Voter");
  await page.goto("/courses/crs_mtx101/notes/1");
  const vote = page.getByRole("button", { name: /^Upvote “Limits: key definitions”/ });
  await expect(vote).toHaveAttribute("aria-pressed", "false");
  const before = Number(await vote.innerText());

  await vote.click();
  await expect(vote).toHaveAttribute("aria-pressed", "true");
  await expect(vote).toHaveText(String(before + 1));

  await page.reload();
  await expect(vote).toHaveAttribute("aria-pressed", "true");
  await expect(vote).toHaveText(String(before + 1));

  await vote.click();
  await expect(vote).toHaveAttribute("aria-pressed", "false");
  await expect(vote).toHaveText(String(before));
});

test("a student uploads a PDF, previews, edits and removes it", async ({ page }) => {
  await registerAndSignIn(page, "Uma Uploader");
  const title = `Circuit laws summary ${Date.now()}`;

  await page.goto("/courses/crs_eex201/notes");
  await page.getByRole("link", { name: "Upload notes", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Upload notes" })).toBeVisible();
  await page.getByLabel("Week", { exact: true }).selectOption({ label: "Week 2" });
  await page.getByLabel("Title").fill(title);
  await page.getByLabel("Description (optional)").fill("Kirchhoff's laws with examples.");
  await page.getByLabel("PDF file").setInputFiles({
    name: "Kirchhoff notes.pdf",
    mimeType: "application/pdf",
    buffer: SAMPLE_PDF,
  });
  await page.getByLabel(/I wrote these notes/).check();
  await page.getByRole("button", { name: "Upload notes" }).click();

  await expect(page).toHaveURL(/\/courses\/crs_eex201\/notes\/2\?.*uploaded=1/);
  await expect(page.getByText("Thanks! Your notes are now available")).toBeVisible();
  const note = page.getByRole("article", { name: title });
  await expect(note).toContainText("Your note");
  await expect(note).toContainText("by Uma Uploader");
  // Authors can't upvote their own notes.
  await expect(note.getByRole("button", { name: /^Upvote/ })).toHaveCount(0);

  const previewUrl = await note.getByRole("link", { name: /Preview/ }).getAttribute("href");
  expect(previewUrl).toMatch(/^\/api\/notes\/note_[\w-]+\/file$/);
  const preview = await page.request.get(previewUrl!);
  expect(preview.status()).toBe(200);
  expect(preview.headers()["content-type"]).toBe("application/pdf");
  expect(preview.headers()["content-disposition"]).toContain(
    'inline; filename="Kirchhoff notes.pdf"',
  );
  expect(preview.headers()["x-content-type-options"]).toBe("nosniff");
  expect((await preview.body()).subarray(0, 5).toString()).toBe("%PDF-");

  await note.getByRole("button", { name: "Edit" }).click();
  const dialog = page.getByRole("dialog", { name: "Edit your note" });
  await dialog.getByLabel("Title").fill(`${title} (updated)`);
  await dialog.getByRole("button", { name: "Save changes" }).click();
  await expect(dialog).toBeHidden();
  const updated = page.getByRole("article", { name: `${title} (updated)` });
  await expect(updated).toBeVisible();

  await updated.getByRole("button", { name: "Remove" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Remove note" }).click();
  await expect(updated).toHaveCount(0);
  expect((await page.request.get(previewUrl!)).status()).toBe(404);
});

test("uploads that aren't real PDFs are rejected", async ({ page }) => {
  await registerAndSignIn(page, "Fiona Faker");
  await page.goto("/courses/crs_eex201/notes/upload?week=3");
  await expect(page.getByLabel("Week", { exact: true })).toHaveValue("3");

  await page.getByLabel("PDF file").setInputFiles({
    name: "slides.pptx",
    mimeType: "application/vnd.ms-powerpoint",
    buffer: Buffer.from("not a pdf"),
  });
  await expect(page.getByText("Only PDF files can be uploaded for now.")).toBeVisible();

  await page.getByLabel("Title").fill("Renamed web page");
  await page.getByLabel("PDF file").setInputFiles({
    name: "renamed.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("<html><script>alert(1)</script></html>"),
  });
  await page.getByLabel(/I wrote these notes/).check();
  await page.getByRole("button", { name: "Upload notes" }).click();
  await expect(page.getByText("This file doesn't look like a valid PDF.")).toBeVisible();
  await expect(page).toHaveURL(/\/upload\?week=3$/);
});

test("note files and uploads are protected", async ({ page, playwright, baseURL }) => {
  // Not signed in: no file access, no uploads.
  const anonymous = await playwright.request.newContext({ baseURL });
  expect((await anonymous.get("/api/notes/note_c101_w1_a/file")).status()).toBe(401);
  const anonymousUpload = await anonymous.post("/api/notes", {
    headers: { Origin: baseURL ?? "" },
    multipart: { title: "x" },
  });
  expect(anonymousUpload.status()).toBe(401);
  await anonymous.dispose();

  // Signed in, but the request comes from another site (CSRF): blocked.
  await devSignIn(page, /^Demo Business Student/);
  const crossSite = await page.request.post("/api/notes", {
    headers: { Origin: "https://evil.example" },
    multipart: {
      offeringId: "off_eex201_2026_27_fall",
      weekNumber: "1",
      title: "Cross-site upload",
      confirmRights: "on",
      file: { name: "x.pdf", mimeType: "application/pdf", buffer: SAMPLE_PDF },
    },
  });
  expect(crossSite.status()).toBe(403);
  expect((await page.request.get("/api/notes/note_c101_w1_a/file")).status()).toBe(200);
  expect((await page.request.get("/api/notes/note_does_not_exist/file")).status()).toBe(404);
});
