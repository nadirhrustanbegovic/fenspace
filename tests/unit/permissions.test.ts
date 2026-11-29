import { describe, expect, it } from "vitest";
import { can } from "@/domain/permissions";

describe("role permissions", () => {
  it("lets students contribute but not moderate", () => {
    expect(can("student", "content:create")).toBe(true);
    expect(can("student", "content:vote")).toBe(true);
    expect(can("student", "content:report")).toBe(true);
    expect(can("student", "moderation:review")).toBe(false);
    expect(can("student", "roles:manage")).toBe(false);
  });

  it("lets moderators moderate but not manage the catalog or roles", () => {
    expect(can("moderator", "content:create")).toBe(true);
    expect(can("moderator", "moderation:review")).toBe(true);
    expect(can("moderator", "faq:manage")).toBe(true);
    expect(can("moderator", "catalog:manage")).toBe(false);
    expect(can("moderator", "roles:manage")).toBe(false);
  });

  it("gives administrators every permission", () => {
    expect(can("admin", "moderation:act")).toBe(true);
    expect(can("admin", "catalog:manage")).toBe(true);
    expect(can("admin", "roles:manage")).toBe(true);
  });
});
