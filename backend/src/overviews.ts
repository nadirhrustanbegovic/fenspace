// Course overviews (brief §6A): what one semester of a course is like. Each section names its
// source, so official syllabus facts are never mixed up with student experience (D-25).
//
// A course_overviews row holds the sections as JSON text. The text is read defensively: a
// section that doesn't have the expected shape is left out instead of breaking the page.

import type { Db } from "./database.ts";

export type OverviewSource = "official" | "student";

export type AssessmentItem = { component: string; weightPercent: number };

export type OverviewSection =
  | { kind: "assessment"; source: OverviewSource; sourceNote: string; items: AssessmentItem[] }
  | { kind: "attendance" | "advice"; source: OverviewSource; sourceNote: string; text: string }
  | { kind: "resources"; source: OverviewSource; sourceNote: string; items: string[] };

export type CourseOverview = {
  offeringId: number;
  sections: OverviewSection[];
  updatedAt: string;
};

const MAX_SECTIONS = 10;
const MAX_ITEMS = 30;
const MAX_NOTE_LENGTH = 200;
const MAX_ITEM_LENGTH = 300;
const MAX_TEXT_LENGTH = 2000;

function shortText(value: unknown, max: number): string | null {
  if (typeof value !== "string") {
    return null;
  }
  const text = value.trim();
  return text === "" || text.length > max ? null : text;
}

function toAssessmentItems(value: unknown): AssessmentItem[] {
  if (!Array.isArray(value)) {
    return [];
  }
  const items: AssessmentItem[] = [];
  value.slice(0, MAX_ITEMS).forEach((item: unknown) => {
    if (typeof item !== "object" || item === null) {
      return;
    }
    const entry = item as Record<string, unknown>;
    const component = shortText(entry.component, MAX_ITEM_LENGTH);
    const weight = entry.weightPercent;
    if (component !== null && typeof weight === "number" && weight >= 0 && weight <= 100) {
      items.push({ component: component, weightPercent: weight });
    }
  });
  return items;
}

function toTextItems(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }
  const items: string[] = [];
  value.slice(0, MAX_ITEMS).forEach((item: unknown) => {
    const text = shortText(item, MAX_ITEM_LENGTH);
    if (text !== null) {
      items.push(text);
    }
  });
  return items;
}

/** One stored section, or null when it isn't a section FENSpace knows how to show. */
function toSection(value: unknown): OverviewSection | null {
  if (typeof value !== "object" || value === null) {
    return null;
  }
  const raw = value as Record<string, unknown>;
  const source = raw.source === "official" || raw.source === "student" ? raw.source : null;
  if (source === null) {
    return null;
  }
  const sourceNote = shortText(raw.sourceNote, MAX_NOTE_LENGTH) ?? "";

  if (raw.kind === "assessment") {
    const items = toAssessmentItems(raw.items);
    return items.length > 0
      ? { kind: "assessment", source: source, sourceNote: sourceNote, items: items }
      : null;
  }
  if (raw.kind === "resources") {
    const items = toTextItems(raw.items);
    return items.length > 0
      ? { kind: "resources", source: source, sourceNote: sourceNote, items: items }
      : null;
  }
  if (raw.kind === "attendance" || raw.kind === "advice") {
    const text = shortText(raw.text, MAX_TEXT_LENGTH);
    return text !== null
      ? { kind: raw.kind, source: source, sourceNote: sourceNote, text: text }
      : null;
  }
  return null;
}

/** The sections stored as JSON text. Anything unreadable is skipped. */
export function parseOverviewSections(json: string): OverviewSection[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch (error) {
    return [];
  }
  if (!Array.isArray(parsed)) {
    return [];
  }
  const sections: OverviewSection[] = [];
  parsed.slice(0, MAX_SECTIONS).forEach((item: unknown) => {
    const section = toSection(item);
    if (section !== null) {
      sections.push(section);
    }
  });
  return sections;
}

/** The semester's overview, or null when it has none (or none that can be shown). */
export function findOverview(db: Db, offeringId: number): CourseOverview | null {
  const row = db
    .prepare("SELECT offering_id, sections, updated_at FROM course_overviews WHERE offering_id = ?")
    .get(offeringId) as { offering_id: number; sections: string; updated_at: string } | undefined;
  if (row === undefined) {
    return null;
  }
  const sections = parseOverviewSections(row.sections);
  return sections.length > 0
    ? { offeringId: row.offering_id, sections: sections, updatedAt: row.updated_at }
    : null;
}
