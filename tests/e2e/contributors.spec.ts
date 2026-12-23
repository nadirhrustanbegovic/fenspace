import { expect, test, type Locator } from "@playwright/test";
import { devSignIn } from "./helpers";

/** Points of each row, in page order. Other tests add content in parallel, so the
 * exact names and scores aren't fixed; the order rules are. */
async function pointsOf(items: Locator): Promise<number[]> {
  return (
    await items.evaluateAll((nodes) => nodes.map((node) => node.getAttribute("data-points")))
  ).map(Number);
}

test("Top Contributors shows a podium and the rest in order", async ({ page }) => {
  await devSignIn(page, /^Demo Student/);
  await page
    .getByRole("navigation", { name: "Main" })
    .getByRole("link", { name: "Top Contributors" })
    .click();
  await expect(page).toHaveURL(/\/contributors$/);
  await expect(page.getByRole("heading", { level: 1, name: "Top Contributors" })).toBeVisible();
  await expect(
    page.getByText(/^(Fall|Spring|Summer) \d{4}\/\d{2} · \d+ contributors$/),
  ).toBeVisible();

  const podium = page.getByRole("list", { name: "Top three" }).getByRole("listitem");
  await expect(podium).toHaveCount(3);
  await expect(podium.nth(0)).toHaveAccessibleName(/^Number 1: /);
  await expect(podium.nth(1)).toHaveAccessibleName(/^Number 2: /);
  await expect(podium.nth(2)).toHaveAccessibleName(/^Number 3: /);
  // Every contributor has an animal avatar.
  await expect(podium.locator("[data-animal]")).toHaveCount(3);

  const rest = page.getByRole("list", { name: "Other contributors" }).getByRole("listitem");
  const points = [...(await pointsOf(podium)), ...(await pointsOf(rest))];
  expect(points.length).toBeGreaterThan(3);
  expect(points).toEqual([...points].sort((a, b) => b - a));
  expect(points.every((value) => value > 0)).toBe(true);

  // The demo student has a seeded note, so they have a place.
  await expect(page.getByText(/^You're #\d+ of \d+ with \d+ points?\.$/)).toBeVisible();
  // Public data only: no email addresses.
  await expect(page.getByRole("main")).not.toContainText("@");

  await page.getByText("How points work").click();
  await expect(page.getByRole("cell", { name: "Note uploaded" })).toBeVisible();
});

test("the period switch shows all-time contributions", async ({ page }) => {
  await devSignIn(page, /^Demo Student/);
  await page.goto("/contributors");
  const periods = page.getByRole("navigation", { name: "Time period" });
  await expect(periods.getByRole("link", { name: "This semester" })).toHaveAttribute(
    "aria-current",
    "true",
  );

  await periods.getByRole("link", { name: "All time" }).click();
  await expect(page).toHaveURL(/\/contributors\?period=all$/);
  await expect(periods.getByRole("link", { name: "All time" })).toHaveAttribute(
    "aria-current",
    "true",
  );
  await expect(page.getByText(/^All time · \d+ contributors$/)).toBeVisible();
  await expect(page.getByRole("list", { name: "Top three" }).getByRole("listitem")).toHaveCount(3);
});

test("the account menu shows the student's animal avatar", async ({ page }) => {
  await devSignIn(page, /^Demo Student/);
  const menu = page.getByRole("button", { name: /Account menu for/ });
  await expect(menu.locator("[data-animal]")).toHaveCount(1);
  const animal = await menu.locator("[data-animal]").getAttribute("data-animal");
  // Same animal on the next page.
  await page.goto("/contributors");
  await expect(
    page.getByRole("button", { name: /Account menu for/ }).locator("[data-animal]"),
  ).toHaveAttribute("data-animal", animal ?? "");
});
