import * as z from "zod";
import type { CourseOverview, CourseOverviewSection, InformationSource } from "./catalog";
import { err, ok, type Result } from "./result";
import { hasControlCharacters } from "./text";

/*
 * Rules for the admin catalog tools. Admins edit only FENSpace's own data (D-41): semester
 * dates and weeks, course offerings and their professor, and course overviews. Courses and
 * professors themselves belong to the team database and stay read-only here.
 */

export const MAX_ADMIN_WEEKS = 30;

const isoDate = z
  .string({ error: "Enter a date." })
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, { error: "Enter a date." })
  .refine((value) => !Number.isNaN(Date.parse(`${value}T00:00:00Z`)), {
    error: "Enter a valid date.",
  });

export const periodUpdateSchema = z
  .object({
    startsOn: isoDate,
    endsOn: isoDate,
    weekCount: z.coerce
      .number({ error: "Enter the number of teaching weeks." })
      .int({ error: "Enter a whole number." })
      .min(1, { error: "A semester has at least 1 week." })
      .max(MAX_ADMIN_WEEKS, { error: `Use at most ${MAX_ADMIN_WEEKS} weeks.` }),
  })
  .refine((value) => value.endsOn > value.startsOn, {
    error: "The semester must end after it starts.",
    path: ["endsOn"],
  });

const optionalId = z
  .string()
  .trim()
  .max(64)
  .transform((value) => (value === "" ? null : value));

export const offeringCreateSchema = z.object({
  periodId: z
    .string({ error: "Choose a semester." })
    .trim()
    .min(1, { error: "Choose a semester." })
    .max(64),
  instructorId: optionalId,
});

export const offeringUpdateSchema = z.object({ instructorId: optionalId });

// ------------------------------------------------------------------ overview form

export const OVERVIEW_TEXT_MAX_LENGTH = 2000;
export const OVERVIEW_SOURCE_NOTE_MAX_LENGTH = 200;
export const OVERVIEW_MAX_ITEMS = 20;

export const OVERVIEW_FORM_SECTIONS = [
  { kind: "assessment", label: "Assessment" },
  { kind: "attendance", label: "Attendance" },
  { kind: "resources", label: "Recommended resources" },
  { kind: "advice", label: "Study advice" },
] as const;
export type OverviewKind = (typeof OVERVIEW_FORM_SECTIONS)[number]["kind"];

/** One text field per section plus its source, as the edit form sends them. */
export type OverviewFormValues = Record<
  `${OverviewKind}Content` | `${OverviewKind}Source` | `${OverviewKind}Note`,
  string
>;

const ASSESSMENT_LINE = /^(.+?)\s*[:–-]\s*(\d{1,3})\s*%?$/;

/** "Midterm: 30" lines, for editing the assessment section as text. */
export function formatAssessment(items: { component: string; weightPercent: number }[]): string {
  return items.map((item) => `${item.component}: ${item.weightPercent}`).join("\n");
}

export function overviewToForm(overview: CourseOverview | null): OverviewFormValues {
  const values = Object.fromEntries(
    OVERVIEW_FORM_SECTIONS.flatMap(({ kind }) => [
      [`${kind}Content`, ""],
      [`${kind}Source`, "official"],
      [`${kind}Note`, ""],
    ]),
  ) as OverviewFormValues;
  for (const section of overview?.sections ?? []) {
    values[`${section.kind}Source`] = section.source;
    values[`${section.kind}Note`] = section.sourceNote;
    values[`${section.kind}Content`] =
      section.kind === "assessment"
        ? formatAssessment(section.items)
        : section.kind === "resources"
          ? section.items.join("\n")
          : section.text;
  }
  return values;
}

function lines(value: string): string[] {
  return value
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

/**
 * Turns the overview form into sections. Empty sections are left out; a section with
 * content needs a source note (e.g. "Course syllabus, Fall 2026/27").
 */
export function parseOverviewForm(
  values: Record<string, string>,
): Result<CourseOverviewSection[], Record<string, string[]>> {
  const errors: Record<string, string[]> = {};
  const sections: CourseOverviewSection[] = [];

  for (const { kind } of OVERVIEW_FORM_SECTIONS) {
    const content = (values[`${kind}Content`] ?? "").trim();
    if (!content) continue;
    const contentKey = `${kind}Content`;
    const noteKey = `${kind}Note`;
    const sourceValue = values[`${kind}Source`];
    const source: InformationSource = sourceValue === "student" ? "student" : "official";
    const sourceNote = (values[noteKey] ?? "").trim().replace(/\s+/g, " ");

    if (content.length > OVERVIEW_TEXT_MAX_LENGTH) {
      errors[contentKey] = [`Use at most ${OVERVIEW_TEXT_MAX_LENGTH} characters.`];
    } else if (hasControlCharacters(content, true)) {
      errors[contentKey] = ["The text contains characters that aren't allowed."];
    }
    if (!sourceNote) {
      errors[noteKey] = ["Say where this comes from, e.g. “Course syllabus, Fall 2026/27”."];
    } else if (sourceNote.length > OVERVIEW_SOURCE_NOTE_MAX_LENGTH) {
      errors[noteKey] = [`Use at most ${OVERVIEW_SOURCE_NOTE_MAX_LENGTH} characters.`];
    } else if (hasControlCharacters(sourceNote, false)) {
      errors[noteKey] = ["The text contains characters that aren't allowed."];
    }
    if (errors[contentKey] || errors[noteKey]) continue;

    if (kind === "assessment") {
      const items: { component: string; weightPercent: number }[] = [];
      for (const line of lines(content)) {
        const match = ASSESSMENT_LINE.exec(line);
        const weight = Number(match?.[2]);
        if (!match?.[1] || !Number.isInteger(weight) || weight < 0 || weight > 100) {
          errors[contentKey] = [
            `Write one component per line, like “Midterm: 30”. Check “${line}”.`,
          ];
          break;
        }
        items.push({ component: match[1].trim(), weightPercent: weight });
      }
      if (errors[contentKey]) continue;
      const total = items.reduce((sum, item) => sum + item.weightPercent, 0);
      if (items.length > OVERVIEW_MAX_ITEMS) {
        errors[contentKey] = [`Use at most ${OVERVIEW_MAX_ITEMS} components.`];
      } else if (total > 100) {
        errors[contentKey] = [`The weights add up to ${total}%; they can't be more than 100%.`];
      } else {
        sections.push({ kind, items, source, sourceNote });
      }
    } else if (kind === "resources") {
      const items = lines(content);
      if (items.length > OVERVIEW_MAX_ITEMS) {
        errors[contentKey] = [`Use at most ${OVERVIEW_MAX_ITEMS} resources.`];
      } else {
        sections.push({ kind, items, source, sourceNote });
      }
    } else {
      sections.push({ kind, text: content, source, sourceNote });
    }
  }

  return Object.keys(errors).length > 0 ? err(errors) : ok(sections);
}
