import { TERMS, type AcademicPeriod, type Term } from "@/domain/catalog";
import { ROLES, type AccountStatus, type Role } from "@/domain/identity";

/*
 * Pure translations between the team database's rows and the app's contracts. No I/O, so
 * they are unit-tested without MySQL.
 */

const MAX_INT = 2_147_483_647;

/**
 * Table IDs are positive INTs; the app passes them around as strings. Any other value
 * (from a URL, say) matches nothing, so callers treat it as "not found".
 */
export function toDbId(id: string | null | undefined): number | null {
  if (typeof id !== "string" || !/^[1-9]\d{0,9}$/.test(id)) return null;
  const value = Number(id);
  return value <= MAX_INT ? value : null;
}

/** Valid IDs only, without duplicates. Callers must handle an empty result (no `IN ()`). */
export function toDbIds(ids: readonly string[]): number[] {
  return [
    ...new Set(
      ids.flatMap((id) => {
        const value = toDbId(id);
        return value === null ? [] : [value];
      }),
    ),
  ];
}

export function fromDbId(value: number): string {
  return String(value);
}

export function fromNullableDbId(value: number | null): string | null {
  return value === null ? null : String(value);
}

/**
 * Teaching weeks aren't stored as rows: an offering has weeks 1..week_count of its
 * semester. A week's ID combines the offering and the week number.
 */
export function weekId(offeringId: string, weekNumber: number): string {
  return `${offeringId}-${weekNumber}`;
}

export function parseWeekId(id: string): { offeringId: number; weekNumber: number } | null {
  const match = /^([1-9]\d{0,9})-([1-9]\d{0,1})$/.exec(id);
  const offeringId = toDbId(match?.[1]);
  if (!match || offeringId === null) return null;
  return { offeringId, weekNumber: Number(match[2]) };
}

export const MAX_WEEKS = 60;

export interface SemesterRow {
  semester_id: number;
  semester_name: string | null;
  academic_year: string | null;
  /** `YYYY-MM-DD` (DATE columns are read as strings). */
  starts_on: string | null;
  ends_on: string | null;
  week_count: number | null;
}

/**
 * The usual IUS calendar, used when a semester row has no dates or week count yet.
 * Migration 0001 writes the same values into the table, where they can be corrected.
 */
const TERM_DEFAULTS: Record<
  Term,
  {
    startsOn: (first: string, second: string) => string;
    endsOn: (first: string, second: string) => string;
    weeks: number;
  }
> = {
  fall: {
    startsOn: (first) => `${first}-10-01`,
    endsOn: (_, second) => `${second}-01-31`,
    weeks: 15,
  },
  spring: {
    startsOn: (_, second) => `${second}-02-16`,
    endsOn: (_, second) => `${second}-06-30`,
    weeks: 14,
  },
  summer: {
    startsOn: (_, second) => `${second}-07-01`,
    endsOn: (_, second) => `${second}-09-15`,
    weeks: 6,
  },
};

/**
 * Maps a `semesters` row ("Fall", "2026/2027") onto an academic period. Rows that can't be
 * understood are skipped (null) rather than guessed.
 */
export function periodFromSemester(
  row: SemesterRow,
): { period: AcademicPeriod; weekCount: number } | null {
  const name = row.semester_name?.trim().toLowerCase();
  const term = TERMS.find((item) => item === name);
  const years = /^(\d{4})\s*\/\s*(\d{4})$/.exec(row.academic_year?.trim() ?? "");
  if (!term || !years) return null;
  const [, first = "", second = ""] = years;
  const defaults = TERM_DEFAULTS[term];
  const weekCount = row.week_count ?? defaults.weeks;
  const clampedWeeks = Math.min(Math.max(Math.trunc(weekCount), 0), MAX_WEEKS);
  return {
    period: {
      id: fromDbId(row.semester_id),
      academicYear: `${first}/${second}`,
      term,
      label: `${term[0]?.toUpperCase()}${term.slice(1)} ${first}/${second.slice(2)}`,
      startsOn: row.starts_on ?? defaults.startsOn(first, second),
      endsOn: row.ends_on ?? defaults.endsOn(first, second),
      weekCount: clampedWeeks,
    },
    weekCount: clampedWeeks,
  };
}

/** `students` keeps first and last name; the app collects one display name. */
export function splitDisplayName(displayName: string): { firstName: string; lastName: string } {
  const [firstName = "", ...rest] = displayName.trim().split(/\s+/);
  return { firstName, lastName: rest.join(" ") };
}

export function joinName(first: string | null, last: string | null): string {
  return [first, last]
    .map((part) => part?.trim() ?? "")
    .filter(Boolean)
    .join(" ");
}

/** `students.username` is required and unique: the email's local part is a natural choice. */
export function usernameFromEmail(email: string): string {
  return (email.split("@")[0] ?? email).slice(0, 90) || "student";
}

export function parseRole(value: string | null): Role {
  return ROLES.find((role) => role === value) ?? "student";
}

/** Anything but an explicit "active" is treated as suspended: fail closed. */
export function parseStatus(value: string | null): AccountStatus {
  return value === "active" ? "active" : "suspended";
}

/**
 * The unique key a MySQL duplicate-entry error refers to, e.g. "email" for
 * "Duplicate entry '…' for key 'students.email'". Null for other errors.
 */
export function duplicateKeyName(error: unknown): string | null {
  if (typeof error !== "object" || error === null) return null;
  const { code, sqlMessage } = error as { code?: unknown; sqlMessage?: unknown };
  if (code !== "ER_DUP_ENTRY" || typeof sqlMessage !== "string") return null;
  const key = /for key '([^']+)'/.exec(sqlMessage)?.[1];
  return key ? (key.split(".").pop() ?? key) : null;
}

/** Escapes LIKE wildcards so a search for "50%" means the text "50%" (escape character: \). */
export function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (match) => `\\${match}`);
}

/** `%word%` patterns, one per search word. */
export function likePatterns(words: readonly string[]): string[] {
  return words.map((word) => `%${escapeLike(word)}%`);
}
