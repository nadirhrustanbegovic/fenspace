import { describe, expect, it } from "vitest";
import { ariaCurrentFor, getActiveSection, NAV_ITEMS } from "@/features/navigation/sections";
import { isDevToolsPath, isProtectedPath } from "@/lib/routes";

describe("active navigation section", () => {
  it.each([
    ["/dashboard", "home"],
    ["/courses", "courses"],
    ["/courses/crs_csx101", "courses"],
    ["/courses/crs_csx101/notes", "courses"],
    ["/courses/crs_csx101/notes/3", "courses"],
    ["/courses/crs_csx101/qa", "courses"],
    ["/questions/q_123", "courses"],
    ["/contributors", "contributors"],
    ["/profile", null],
    ["/coursesy", null],
  ])("%s -> %s", (pathname, expected) => {
    expect(getActiveSection(pathname)).toBe(expected);
  });

  it("has the Home, Courses and Top Contributors tabs, in that order", () => {
    expect(NAV_ITEMS.map((item) => item.label)).toEqual(["Home", "Courses", "Top Contributors"]);
  });

  it('marks the section page as "page" and pages inside it as "true"', () => {
    const courses = NAV_ITEMS.find((item) => item.id === "courses");
    if (!courses) throw new Error("missing courses item");
    expect(ariaCurrentFor(courses, "courses", "/courses")).toBe("page");
    expect(ariaCurrentFor(courses, "courses", "/courses/c1/notes")).toBe("true");
    expect(ariaCurrentFor(courses, "home", "/dashboard")).toBeUndefined();
  });
});

describe("route classification", () => {
  it.each([
    "/dashboard",
    "/courses",
    "/courses/x/notes",
    "/contributors",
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
