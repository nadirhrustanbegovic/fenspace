import { describe, expect, it } from "vitest";
import { DEFAULT_AFTER_SIGN_IN, safeRedirectPath } from "@/domain/redirect";

describe("safeRedirectPath", () => {
  it("keeps same-origin paths with query and hash", () => {
    expect(safeRedirectPath("/courses/crs_csx101/notes?week=3#top")).toBe(
      "/courses/crs_csx101/notes?week=3#top",
    );
    expect(safeRedirectPath("/profile")).toBe("/profile");
  });

  it.each([
    ["absolute URL", "https://evil.example/phish"],
    ["protocol-relative URL", "//evil.example"],
    ["backslash trick", "/\\evil.example"],
    ["javascript URL", "javascript:alert(1)"],
    ["relative path", "dashboard"],
    ["control characters", "/dash\nboard"],
    ["empty string", ""],
    ["non-string", 42],
    ["very long value", `/${"a".repeat(600)}`],
  ])("falls back for %s", (_label, input) => {
    expect(safeRedirectPath(input)).toBe(DEFAULT_AFTER_SIGN_IN);
  });

  it("never redirects back into the auth flow", () => {
    expect(safeRedirectPath("/login")).toBe(DEFAULT_AFTER_SIGN_IN);
    expect(safeRedirectPath("/verify?token=abc")).toBe(DEFAULT_AFTER_SIGN_IN);
  });

  it("supports a custom fallback", () => {
    expect(safeRedirectPath(undefined, "/notes")).toBe("/notes");
  });
});
