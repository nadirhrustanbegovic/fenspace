import { describe, expect, it } from "vitest";
import {
  hasPlusTag,
  isAllowedEmailDomain,
  isEligibleStudentEmail,
  normalizeEmail,
} from "@/domain/email";

const ALLOWED = ["student.ius.edu.ba"];

describe("student email eligibility", () => {
  it("accepts the exact student domain, case-insensitively", () => {
    expect(isEligibleStudentEmail("amina.hodzic@student.ius.edu.ba", ALLOWED)).toBe(true);
    expect(isEligibleStudentEmail("  Amina.Hodzic@STUDENT.IUS.EDU.BA ", ALLOWED)).toBe(true);
  });

  it.each([
    ["staff domain", "someone@ius.edu.ba"],
    ["subdomain", "someone@x.student.ius.edu.ba"],
    ["look-alike suffix", "someone@student.ius.edu.ba.example.com"],
    ["other provider", "someone@gmail.com"],
    ["two @ signs", "a@b@student.ius.edu.ba"],
    ["missing local part", "@student.ius.edu.ba"],
  ])("rejects %s", (_label, email) => {
    expect(isEligibleStudentEmail(email, ALLOWED)).toBe(false);
  });

  it("rejects +tag addresses that would allow multiple accounts per mailbox", () => {
    expect(hasPlusTag("amina+second@student.ius.edu.ba")).toBe(true);
    expect(isAllowedEmailDomain("amina+second@student.ius.edu.ba", ALLOWED)).toBe(true);
    expect(isEligibleStudentEmail("amina+second@student.ius.edu.ba", ALLOWED)).toBe(false);
  });

  it("normalizes by trimming and lower-casing", () => {
    expect(normalizeEmail("  Mixed.Case@Student.IUS.edu.ba\t")).toBe(
      "mixed.case@student.ius.edu.ba",
    );
  });
});
