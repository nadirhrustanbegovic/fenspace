import { expect, test } from "@playwright/test";
import {
  DEMO,
  expectNoSidewaysScroll,
  newSignedOutPage,
  registerAndSignIn,
  samplePdf,
  shareNote,
  uniqueEmail,
  uniqueTitle,
} from "./helpers.ts";

// Tests run in parallel against one server: each uses its own notes and titles, and checks
// only those, never counts that other tests change.

test("the Courses tab lists every course and filters it while typing", async ({
  page,
  request,
}) => {
  await registerAndSignIn(page, request);
  await page
    .getByRole("navigation", { name: "Main" })
    .getByRole("link", { name: "Courses" })
    .click();
  await expect(page).toHaveURL("/courses");
  await expect(page.getByRole("heading", { level: 1, name: "Courses" })).toBeVisible();
  await expect(page.getByText("6 courses", { exact: true })).toBeVisible();

  const search = page.getByRole("searchbox", { name: "Search courses" });
  await search.fill("csx 1");
  await expect(page.getByText("1 course matching “csx 1”")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Introduction to Programming" })).toBeVisible();

  await search.fill("");
  await page
    .getByLabel("Program", { exact: true })
    .selectOption({ label: "Business Administration" });
  await expect(page.getByText("1 course", { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Principles of Management" })).toBeVisible();

  await search.fill("quantum");
  await expect(page.getByRole("heading", { name: "No courses found" })).toBeVisible();
  await page.getByRole("button", { name: "Clear filters" }).click();
  await expect(page.getByText("6 courses", { exact: true })).toBeVisible();
  await expect(page.getByLabel("Program", { exact: true })).toHaveValue("");
});

test("a course opens on the current semester, with one card per week and older semesters labeled", async ({
  page,
  request,
}) => {
  await registerAndSignIn(page, request);
  await page.goto("/courses");
  await page
    .getByRole("link", { name: "Study notes for CSX101 Introduction to Programming" })
    .click();

  await expect(
    page.getByRole("heading", { level: 1, name: "Introduction to Programming" }),
  ).toBeVisible();
  await expect(page.getByText(/^Ana Example · (Fall|Spring) \d{4}\/\d{2}$/)).toBeVisible();
  await expect(
    page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Courses" }),
  ).toHaveAttribute("aria-current", "page");
  const weeks = page.getByRole("region", { name: /^Weekly notes/ }).getByRole("article");
  await expect(weeks).toHaveCount(15);

  const semesters = page.getByRole("navigation", { name: "Semester" }).getByRole("link");
  await expect(semesters.first()).toHaveAttribute("aria-current", "true");
  await semesters.nth(1).click();
  await expect(page).toHaveURL(`/courses/1/notes/${DEMO.csx101.past}`);
  await expect(page.getByText(/^You're viewing .+, a past semester\.$/)).toBeVisible();
  await expect(weeks).toHaveCount(14);

  await page.getByRole("link", { name: "Course Q&A" }).click();
  await expect(page).toHaveURL(`/courses/1/qa/${DEMO.csx101.past}`);
  await expect(
    page.getByRole("heading", { name: /^About (Fall|Spring) \d{4}\/\d{2}$/ }),
  ).toBeVisible();

  await page.goto(`/courses/${DEMO.csx499.courseId}/notes`);
  await expect(
    page.getByRole("heading", { name: "No semesters listed for this course" }),
  ).toBeVisible();
  await page.goto("/courses/999/notes");
  await expect(page.getByText("This course doesn't exist.")).toBeVisible();
});

test("a student uploads a PDF to a week and sees it first in that week", async ({
  page,
  request,
}, testInfo) => {
  await registerAndSignIn(page, request, uniqueEmail(), "Selma Example");
  const week = testInfo.project.name === "desktop-chromium" ? 4 : 5;
  const title = uniqueTitle("Stacks and queues");

  await page.goto(`/courses/${DEMO.csx210.courseId}/notes`);
  await page.getByRole("link", { name: "Upload notes", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Upload notes" })).toBeVisible();

  await page.getByLabel("Week").selectOption({ label: `Week ${week}` });
  await page.getByLabel("Title").fill(title);
  await page.getByLabel("Description (optional)").fill("Worked examples\nand a summary table.");
  await page.getByLabel("PDF file").setInputFiles({
    name: "Sedmica 4 – stekovi.pdf",
    mimeType: "application/pdf",
    buffer: samplePdf(title),
  });
  await expect(page.getByText(/Sedmica 4 – stekovi\.pdf · \d+ B · ready to share/)).toBeVisible();
  await page.getByLabel(/I wrote these notes/).check();
  await page.getByRole("button", { name: "Share notes" }).click();

  await expect(page).toHaveURL(
    `/courses/${DEMO.csx210.courseId}/notes/${DEMO.csx210.current}/weeks/${week}`,
  );
  await expect(page.getByRole("status")).toHaveText(
    "Thanks! Your notes are now available to other students.",
  );
  const note = page.getByRole("article", { name: title });
  await expect(note).toBeVisible();
  await expect(note.getByText("Your note", { exact: true })).toBeVisible();
  await expect(note.getByText(/^by Selma Example · /)).toBeVisible();
  await expect(note.getByText("and a summary table.")).toBeVisible();

  const preview = note.getByRole("link", { name: /^Preview/ });
  const href = await preview.getAttribute("href");
  const file = await page.request.get(href as string);
  expect(file.status()).toBe(200);
  expect(file.headers()["content-type"]).toBe("application/pdf");
  await expect(note.getByRole("link", { name: /^Download/ })).toHaveAttribute(
    "download",
    "Sedmica 4 – stekovi.pdf",
  );

  await page.getByRole("link", { name: "All weeks" }).click();
  await expect(
    page.getByRole("article", { name: `Week ${week}` }).getByRole("link", { name: /View all/ }),
  ).toBeVisible();
});

test("the upload form explains what's wrong before anything is shared", async ({
  page,
  request,
}) => {
  await registerAndSignIn(page, request);
  await page.goto(`/courses/${DEMO.mtx101.courseId}/notes/${DEMO.mtx101.current}/weeks/2/upload`);
  await expect(page.getByLabel("Week")).toHaveValue("2");

  const file = page.getByLabel("PDF file");
  await file.setInputFiles({
    name: "notes.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("hi"),
  });
  await expect(page.getByText("Only PDF files can be uploaded for now.")).toBeVisible();
  await file.setInputFiles({
    name: "fake.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("<html>not a pdf</html>"),
  });
  await expect(page.getByText("This file doesn't look like a valid PDF.")).toBeVisible();

  await page.getByRole("button", { name: "Share notes" }).click();
  await expect(page.getByRole("alert")).toHaveText("Please fix the highlighted fields.");
  await expect(page.getByText("Give your notes a title.")).toBeVisible();
  await expect(page.getByText("Confirm that you're allowed to share this file.")).toBeVisible();
  await expect(page.getByLabel("Title")).toBeFocused();

  await page.getByRole("link", { name: "Cancel" }).click();
  await expect(page).toHaveURL(
    `/courses/${DEMO.mtx101.courseId}/notes/${DEMO.mtx101.current}/weeks/2`,
  );
});

test("classmates can upvote a note, but nobody can upvote their own", async ({
  page,
  request,
  browser,
}) => {
  await registerAndSignIn(page, request, uniqueEmail(), "Amar Author");
  const title = uniqueTitle("Pointers cheat sheet");
  await shareNote(page, { offeringId: DEMO.csx101.current, weekNumber: 6, title: title });
  const weekUrl = `/courses/1/notes/${DEMO.csx101.current}/weeks/6`;

  const classmate = await newSignedOutPage(browser);
  await registerAndSignIn(classmate, request, uniqueEmail(), "Hana Reader");
  await classmate.goto(weekUrl);
  const upvote = classmate
    .getByRole("article", { name: title })
    .getByRole("button", { name: `Upvote “${title}”, 0 votes` });
  await upvote.click();
  const voted = classmate
    .getByRole("article", { name: title })
    .getByRole("button", { name: `Upvote “${title}”, 1 vote` });
  await expect(voted).toHaveAttribute("aria-pressed", "true");
  await classmate.reload();
  await expect(voted).toHaveAttribute("aria-pressed", "true");
  await classmate.context().close();

  await page.goto(weekUrl);
  const own = page.getByRole("article", { name: title });
  await expect(own.getByRole("button", { name: /^Upvote/ })).toHaveCount(0);
  await expect(own.getByText("1 vote (your note)")).toBeAttached();
});

test("a week's notes are sorted by votes, or by date at the press of a button", async ({
  page,
  request,
  browser,
}) => {
  await registerAndSignIn(page, request);
  const older = uniqueTitle("Ohm's law basics");
  const newer = uniqueTitle("Kirchhoff's laws");
  await shareNote(page, { offeringId: DEMO.eex201.current, weekNumber: 8, title: older });
  await page.waitForTimeout(20);
  await shareNote(page, { offeringId: DEMO.eex201.current, weekNumber: 8, title: newer });
  const weekUrl = `/courses/${DEMO.eex201.courseId}/notes/${DEMO.eex201.current}/weeks/8`;

  const classmate = await newSignedOutPage(browser);
  await registerAndSignIn(classmate, request);
  await classmate.goto(weekUrl);
  await classmate
    .getByRole("article", { name: older })
    .getByRole("button", { name: /^Upvote/ })
    .click();
  await expect(
    classmate.getByRole("article", { name: older }).getByRole("button", { name: /1 vote$/ }),
  ).toBeVisible();
  await classmate.context().close();

  await page.goto(weekUrl);
  const titles = page.getByRole("list").last().getByRole("heading", { level: 3 });
  const order = async () => {
    const all = await titles.allTextContents();
    return all.indexOf(older) < all.indexOf(newer) ? "older first" : "newer first";
  };
  await expect(page.getByRole("button", { name: "Most votes" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  expect(await order()).toBe("older first");
  await page.getByRole("button", { name: "Newest" }).click();
  await expect(page.getByRole("button", { name: "Newest" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  expect(await order()).toBe("newer first");
});

test("authors can edit and remove their own notes", async ({ page, request }) => {
  await registerAndSignIn(page, request);
  const title = uniqueTitle("Limits summary");
  await shareNote(page, { offeringId: DEMO.mtx101.current, weekNumber: 3, title: title });
  await page.goto(`/courses/${DEMO.mtx101.courseId}/notes/${DEMO.mtx101.current}/weeks/3`);

  const note = page.getByRole("article", { name: title });
  await note.getByRole("button", { name: /^Edit/ }).click();
  const fixed = `${title} (fixed)`;
  await page.getByLabel("Title").fill(fixed);
  await page.getByLabel("Description (optional)").fill("Now with the epsilon-delta proofs.");
  await page.getByRole("button", { name: "Save changes" }).click();
  const edited = page.getByRole("article", { name: fixed });
  await expect(edited.getByText("Now with the epsilon-delta proofs.")).toBeVisible();

  page.once("dialog", (dialog) => {
    expect(dialog.message()).toContain(`Remove “${fixed}”?`);
    dialog.accept();
  });
  await edited.getByRole("button", { name: /^Remove/ }).click();
  await expect(page.getByRole("status")).toHaveText("Your note was removed.");
  await expect(page.getByRole("article", { name: fixed })).toHaveCount(0);
});

test("the course pages fit a phone screen", async ({ page, request }) => {
  await registerAndSignIn(page, request);
  await shareNote(page, {
    offeringId: DEMO.csx101.current,
    weekNumber: 7,
    title: uniqueTitle("A rather long title about recursion and iteration"),
  });
  await page.setViewportSize({ width: 320, height: 700 });
  const paths = [
    "/courses",
    "/courses/1/notes",
    `/courses/1/notes/${DEMO.csx101.current}/weeks/7`,
    `/courses/1/notes/${DEMO.csx101.current}/upload`,
    "/courses/1/qa",
  ];
  for (let i = 0; i < paths.length; i++) {
    await page.goto(paths[i]);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expectNoSidewaysScroll(page);
  }
});
