import { describe, expect, it } from "vitest";
import { joinName, splitDisplayName } from "../src/accounts.ts";
import { readCookie } from "../src/cookies.ts";
import { can, toRole } from "../src/permissions.ts";
import { createRateLimiter } from "../src/rate-limit.ts";
import {
  checkDisplayName,
  checkStudentEmail,
  cleanDisplayName,
  safeRedirectPath,
  toId,
} from "../src/validation.ts";

const DOMAINS = ["student.ius.edu.ba"];

describe("student email", () => {
  it("accepts plain addresses on the exact domain", () => {
    expect(checkStudentEmail("lena.example@student.ius.edu.ba", DOMAINS)).toBeNull();
  });

  it("refuses other domains, subdomains and look-alikes", () => {
    const message = "Use your IUS student email ending in @student.ius.edu.ba.";
    expect(checkStudentEmail("a@ius.edu.ba", DOMAINS)).toBe(message);
    expect(checkStudentEmail("a@x.student.ius.edu.ba", DOMAINS)).toBe(message);
    expect(checkStudentEmail("a@student.ius.edu.ba.example.com", DOMAINS)).toBe(message);
  });

  it("refuses +tags, bad shapes and very long addresses", () => {
    expect(checkStudentEmail("a+b@student.ius.edu.ba", DOMAINS)).toBe(
      'Use your plain student address, without a "+" tag.',
    );
    expect(checkStudentEmail("", DOMAINS)).toBe("Enter your IUS student email.");
    expect(checkStudentEmail("a@@student.ius.edu.ba", DOMAINS)).toBe(
      "Enter a valid email address.",
    );
    expect(checkStudentEmail("a b@student.ius.edu.ba", DOMAINS)).toBe(
      "Enter a valid email address.",
    );
    expect(checkStudentEmail(`${"a".repeat(250)}@student.ius.edu.ba`, DOMAINS)).toBe(
      "That email address is too long.",
    );
  });
});

describe("display name", () => {
  it("allows letters from any alphabet, digits and a few symbols", () => {
    expect(checkDisplayName("Đorđe Šaković")).toBeNull();
    expect(checkDisplayName("O'Neil-Smith Jr.")).toBeNull();
    expect(checkDisplayName("Student_42")).toBeNull();
  });

  it("refuses names that are too short, too long or full of symbols", () => {
    expect(checkDisplayName("A")).toBe("Use at least 2 characters.");
    expect(checkDisplayName("A".repeat(41))).toBe("Use at most 40 characters.");
    expect(checkDisplayName("<script>")).toBe("Use letters, numbers, spaces and . ' - _ only.");
    expect(checkDisplayName("-dash first")).toBe("Use letters, numbers, spaces and . ' - _ only.");
  });

  it("is tidied before it is checked, and split into first and last name for the database", () => {
    expect(cleanDisplayName("  Amina   Hodžić ")).toBe("Amina Hodžić");
    expect(splitDisplayName("Amina Hodžić Begić")).toEqual({
      firstName: "Amina",
      lastName: "Hodžić Begić",
    });
    expect(splitDisplayName("Mirza")).toEqual({ firstName: "Mirza", lastName: "" });
    expect(joinName("Mirza", "")).toBe("Mirza");
  });
});

describe("ids", () => {
  it("only accepts positive whole numbers", () => {
    expect(toId("12")).toBe(12);
    expect(toId(7)).toBe(7);
    expect(toId("0")).toBeNull();
    expect(toId("1.5")).toBeNull();
    expect(toId("abc")).toBeNull();
    expect(toId("")).toBeNull();
    expect(toId(null)).toBeNull();
  });
});

describe("safe redirects", () => {
  it("keeps paths on this site", () => {
    expect(safeRedirectPath("/courses/12?tab=notes#week-3")).toBe("/courses/12?tab=notes#week-3");
  });

  it("refuses other sites and tricks that browsers treat as other sites", () => {
    expect(safeRedirectPath("https://evil.example")).toBe("/dashboard");
    expect(safeRedirectPath("//evil.example")).toBe("/dashboard");
    expect(safeRedirectPath("/\\evil.example")).toBe("/dashboard");
    expect(safeRedirectPath("/courses\n/x")).toBe("/dashboard");
    expect(safeRedirectPath("courses")).toBe("/dashboard");
    expect(safeRedirectPath(42)).toBe("/dashboard");
  });

  it("refuses the sign-in pages, which would loop", () => {
    expect(safeRedirectPath("/login")).toBe("/dashboard");
    expect(safeRedirectPath("/verify/abc")).toBe("/dashboard");
    expect(safeRedirectPath("/register?x=1")).toBe("/dashboard");
    expect(safeRedirectPath("/loginx")).toBe("/loginx");
  });
});

describe("cookies", () => {
  it("finds one cookie among several", () => {
    expect(readCookie("a=1; fenspace_session=abc; b=2", "fenspace_session")).toBe("abc");
    expect(readCookie("fenspace_sessionx=1", "fenspace_session")).toBeNull();
    expect(readCookie(undefined, "fenspace_session")).toBeNull();
  });
});

describe("permissions", () => {
  it("give each role its own permissions plus the ones below it", () => {
    expect(can("student", "content:create")).toBe(true);
    expect(can("student", "moderation:review")).toBe(false);
    expect(can("moderator", "moderation:act")).toBe(true);
    expect(can("moderator", "roles:manage")).toBe(false);
    expect(can("admin", "audit:read")).toBe(true);
    expect(can("admin", "content:vote")).toBe(true);
  });

  it("treat unknown roles as students", () => {
    expect(toRole("superuser")).toBe("student");
    expect(toRole(null)).toBe("student");
  });
});

describe("rate limiter", () => {
  it("allows the limit, then says how long to wait, per key", () => {
    const limiter = createRateLimiter(2, 60000);
    expect(limiter.consume("a").allowed).toBe(true);
    expect(limiter.consume("a").allowed).toBe(true);
    const third = limiter.consume("a");
    expect(third.allowed).toBe(false);
    expect(third.retryAfterSeconds).toBeGreaterThan(55);
    expect(limiter.consume("b").allowed).toBe(true);
  });
});
