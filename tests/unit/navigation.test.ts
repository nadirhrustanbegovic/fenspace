import { describe, expect, it } from "vitest";
import { ariaCurrentFor, getActiveSection, NAV_ITEMS } from "@/features/navigation/sections";
import { isDevToolsPath, isProtectedPath } from "@/lib/routes";

describe("active navigation section", () => {
  it.each([
    ["/dashboard", "home"],
    ["/notes", "notes"],
    ["/courses/crs_csx101/notes", "notes"],
    ["/courses/crs_csx101/notes/3", "notes"],
    ["/qa", "qa"],
    ["/courses/crs_csx101/qa", "qa"],
    ["/questions/q_123", "qa"],
    ["/courses", "courses"],
    ["/courses/crs_csx101", "courses"],
    ["/profile", null],
    ["/notesy", null],
  ])("%s -> %s", (pathname, expected) => {
    expect(getActiveSection(pathname)).toBe(expected);
  });

  it('marks the section page as "page" and pages inside it as "true"', () => {
    const notes = NAV_ITEMS.find((item) => item.id === "notes");
    if (!notes) throw new Error("missing notes item");
    expect(ariaCurrentFor(notes, "notes", "/notes")).toBe("page");
    expect(ariaCurrentFor(notes, "notes", "/courses/c1/notes")).toBe("true");
    expect(ariaCurrentFor(notes, "qa", "/qa")).toBeUndefined();
  });
});

describe("route classification", () => {
  it.each([
    "/dashboard",
    "/notes",
    "/qa",
    "/courses/x/notes",
    "/questions/q1",
    "/profile",
    "/admin",
  ])("%s is protected", (pathname) => {
    expect(isProtectedPath(pathname)).toBe(true);
  });

  it.each(["/", "/login", "/register", "/verify", "/check-email", "/guidelines", "/adminx"])(
    "%s is public",
    (pathname) => {
      expect(isProtectedPath(pathname)).toBe(false);
    },
  );

  it("recognizes development tool paths", () => {
    expect(isDevToolsPath("/dev/mailbox")).toBe(true);
    expect(isDevToolsPath("/developer")).toBe(false);
  });
});
