import * as z from "zod";

/** Public profile IDs are random, so profiles can't be found by counting account numbers. */
const PUBLIC_ID_PATTERN = /^[a-f0-9]{16}$/;

export function isPublicId(value: unknown): value is string {
  return typeof value === "string" && PUBLIC_ID_PATTERN.test(value);
}

export function profileHref(publicId: string): string {
  return `/people/${encodeURIComponent(publicId)}`;
}

const YEAR_ERROR = "Choose a year from the list.";

/** What students change about themselves. Display names are corrected by an admin. */
export const profileUpdateSchema = z.object({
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
});

/** How many of each kind of contribution a profile lists. */
export const PROFILE_LIST_LIMIT = 10;
