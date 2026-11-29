import { describe, expect, it } from "vitest";
import * as z from "zod";
import { displayNameSchema, registrationSchema } from "@/domain/auth-schemas";
import { validRegistration } from "./helpers";

const schema = registrationSchema(["student.ius.edu.ba"]);

function firstErrors(input: unknown) {
  const result = schema.safeParse(input);
  if (result.success) return {};
  const fieldErrors = z.flattenError(result.error).fieldErrors as Record<
    string,
    string[] | undefined
  >;
  return Object.fromEntries(
    Object.entries(fieldErrors).map(([key, messages]) => [key, messages?.[0]]),
  );
}

describe("registration schema", () => {
  it("accepts a valid registration and normalizes values", () => {
    const result = schema.parse(
      validRegistration({
        email: "  Amina.Hodzic@Student.IUS.edu.ba ",
        displayName: "  Amina   Hodžić ",
      }),
    );
    expect(result).toEqual({
      displayName: "Amina Hodžić",
      email: "amina.hodzic@student.ius.edu.ba",
      programId: "prg_ce",
      yearOfStudy: 2,
      acceptGuidelines: "on",
    });
  });

  it("treats an empty year of study as not shared", () => {
    expect(schema.parse(validRegistration({ yearOfStudy: "" })).yearOfStudy).toBeNull();
  });

  it("explains the first problem with each field", () => {
    expect(firstErrors(validRegistration({ email: "" })).email).toBe(
      "Enter your IUS student email.",
    );
    expect(firstErrors(validRegistration({ email: "not-an-email" })).email).toBe(
      "Enter a valid email address.",
    );
    expect(firstErrors(validRegistration({ email: "amina@gmail.com" })).email).toBe(
      "Use your IUS student email ending in @student.ius.edu.ba.",
    );
    expect(firstErrors(validRegistration({ email: "amina+x@student.ius.edu.ba" })).email).toBe(
      'Use your plain student address, without a "+" tag.',
    );
    expect(firstErrors(validRegistration({ programId: "" })).programId).toBe(
      "Choose your study program.",
    );
    expect(firstErrors(validRegistration({ yearOfStudy: "9" })).yearOfStudy).toBe(
      "Choose a year from the list.",
    );
    expect(firstErrors(validRegistration({ acceptGuidelines: "" })).acceptGuidelines).toBe(
      "Please accept the community guidelines to continue.",
    );
  });
});

describe("display names", () => {
  it.each(["Đorđe Ćatić", "Šejla Žunić", "Mirza", "O'Neil", "Ana-Marija", "Student 2026"])(
    "accepts %s",
    (name) => {
      expect(displayNameSchema.safeParse(name).success).toBe(true);
    },
  );

  it.each(["A", "<script>", "   ", "-dash first", "x".repeat(41), "emoji 🎓"])(
    "rejects %s",
    (name) => {
      expect(displayNameSchema.safeParse(name).success).toBe(false);
    },
  );
});
