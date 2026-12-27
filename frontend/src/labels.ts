// Labels shown in more than one place.

import type { ReportReason } from "./types.ts";

export const YEAR_OF_STUDY_OPTIONS = [
  { value: "1", label: "1st year" },
  { value: "2", label: "2nd year" },
  { value: "3", label: "3rd year" },
  { value: "4", label: "4th year" },
  { value: "5", label: "5th year or later" },
];

/** "3rd year", or null when the student preferred not to say. */
export function yearOfStudyLabel(year: number | null): string | null {
  const option = YEAR_OF_STUDY_OPTIONS.filter((item) => item.value === String(year))[0];
  return option ? option.label : null;
}

// ---------- Reporting and moderation (phase 6) ----------

/** The server checks these again; its lists are in backend/src/moderation.ts. */
export const REPORT_REASON_OPTIONS: { value: ReportReason; label: string }[] = [
  { value: "inaccurate", label: "Inaccurate or misleading" },
  { value: "inappropriate", label: "Disrespectful or inappropriate" },
  { value: "copyright", label: "Copyrighted, or not allowed to be shared" },
  { value: "sensitive", label: "Private or sensitive information" },
  { value: "other", label: "Something else" },
];

export const REPORT_DETAILS_MAX_LENGTH = 500;
export const MODERATION_REASON_MIN_LENGTH = 3;
export const MODERATION_REASON_MAX_LENGTH = 500;
