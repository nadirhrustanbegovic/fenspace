import * as z from "zod";
import { hasPlusTag, isAllowedEmailDomain } from "./email";

export const DISPLAY_NAME_MIN_LENGTH = 2;
export const DISPLAY_NAME_MAX_LENGTH = 40;

/** Letters (any script, incl. č ć đ š ž), digits, spaces and . ' ’ _ - ; must start with a letter or digit. */
const DISPLAY_NAME_PATTERN = /^[\p{L}\p{N}][\p{L}\p{M}\p{N} .'’_-]*$/u;

export const displayNameSchema = z
  .string({ error: "Enter a display name." })
  .trim()
  .min(DISPLAY_NAME_MIN_LENGTH, { error: `Use at least ${DISPLAY_NAME_MIN_LENGTH} characters.` })
  .max(DISPLAY_NAME_MAX_LENGTH, { error: `Use at most ${DISPLAY_NAME_MAX_LENGTH} characters.` })
  .regex(DISPLAY_NAME_PATTERN, { error: "Use letters, numbers, spaces and . ' - _ only." })
  .transform((value) => value.replace(/\s+/g, " "));

export function studentEmailSchema(allowedDomains: readonly string[]) {
  const domainHint = allowedDomains.map((domain) => `@${domain}`).join(" or ");
  return z
    .string({ error: "Enter your IUS student email." })
    .trim()
    .toLowerCase()
    .min(1, { error: "Enter your IUS student email." })
    .max(254, { error: "That email address is too long." })
    .pipe(z.email({ error: "Enter a valid email address." }))
    .refine((email) => !hasPlusTag(email), {
      error: 'Use your plain student address, without a "+" tag.',
    })
    .refine((email) => isAllowedEmailDomain(email, allowedDomains), {
      error: `Use your IUS student email ending in ${domainHint}.`,
    });
}

const YEAR_ERROR = "Choose a year from the list.";

export function registrationSchema(allowedDomains: readonly string[]) {
  return z.object({
    displayName: displayNameSchema,
    email: studentEmailSchema(allowedDomains),
    programId: z
      .string({ error: "Choose your study program." })
      .trim()
      .min(1, { error: "Choose your study program." })
      .max(64, { error: "Choose your study program." }),
    yearOfStudy: z.preprocess(
      (value) => (value === "" || value === null || value === undefined ? null : value),
      z.coerce
        .number({ error: YEAR_ERROR })
        .int({ error: YEAR_ERROR })
        .min(1, { error: YEAR_ERROR })
        .max(5, { error: YEAR_ERROR })
        .nullable(),
    ),
    acceptGuidelines: z.literal("on", {
      error: "Please accept the community guidelines to continue.",
    }),
  });
}

export type RegistrationInput = z.output<ReturnType<typeof registrationSchema>>;

export function signInSchema(allowedDomains: readonly string[]) {
  return z.object({
    email: studentEmailSchema(allowedDomains),
    next: z.string().max(512).optional(),
  });
}
