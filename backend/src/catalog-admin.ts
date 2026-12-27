// The admins' catalog tools (D-41, D-51). They edit only FENSpace's own data: semester dates and
// teaching weeks, course offerings and their professor, and course overviews. Courses and
// professors themselves come from the team database and stay read-only.

import {
  MAX_WEEKS,
  offeringsOf,
  periodStatus,
  type Catalog,
  type PeriodStatus,
} from "./catalog.ts";
import type { Db } from "./database.ts";
import { findOverview, type CourseOverview, type OverviewSection } from "./overviews.ts";
import { checkText, cleanText, optionalId, type FieldErrors } from "./validation.ts";

// ---------- Semesters ----------

export type SemesterAdminView = {
  id: number;
  label: string;
  startsOn: string;
  endsOn: string;
  weekCount: number;
  status: PeriodStatus;
};

/** Every semester, newest first. */
export function semesterViews(catalog: Catalog, today: string): SemesterAdminView[] {
  const views: SemesterAdminView[] = [];
  for (const id in catalog.periodById) {
    const period = catalog.periodById[id];
    views.push({
      id: period.id,
      label: period.label,
      startsOn: period.startsOn,
      endsOn: period.endsOn,
      weekCount: period.weekCount,
      status: periodStatus(period, today),
    });
  }
  return views.sort((a, b) => b.startsOn.localeCompare(a.startsOn) || b.id - a.id);
}

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** A real calendar date written as YYYY-MM-DD ("2027-02-30" is not one). */
function isCalendarDate(value: string): boolean {
  if (!DATE_PATTERN.test(value)) {
    return false;
  }
  const parts = value.split("-");
  const year = Number(parts[0]);
  const month = Number(parts[1]);
  const day = Number(parts[2]);
  // Day 0 of the next month is the last day of this one.
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return (
    year >= 2000 && year <= 2100 && month >= 1 && month <= 12 && day >= 1 && day <= daysInMonth
  );
}

export type SemesterValues = { startsOn: string; endsOn: string; weekCount: number };

export function checkSemesterUpdate(body: Record<string, unknown>): {
  values: SemesterValues;
  errors: FieldErrors;
} {
  const errors: FieldErrors = {};
  const startsOn = cleanText(body.startsOn, false);
  const endsOn = cleanText(body.endsOn, false);
  if (!isCalendarDate(startsOn)) {
    errors.startsOn = "Enter the first day as a date.";
  }
  if (!isCalendarDate(endsOn)) {
    errors.endsOn = "Enter the last day as a date.";
  } else if (errors.startsOn === undefined && endsOn <= startsOn) {
    errors.endsOn = "The semester must end after it starts.";
  }
  const weekCount = typeof body.weekCount === "string" ? Number(body.weekCount) : body.weekCount;
  if (typeof weekCount !== "number" || Math.trunc(weekCount) !== weekCount) {
    errors.weekCount = "Enter the number of teaching weeks as a whole number.";
  } else if (weekCount < 1 || weekCount > MAX_WEEKS) {
    errors.weekCount = `Use 1 to ${MAX_WEEKS} weeks.`;
  }
  return {
    values: {
      startsOn: startsOn,
      endsOn: endsOn,
      weekCount: typeof weekCount === "number" ? weekCount : 0,
    },
    errors: errors,
  };
}

/**
 * With fewer teaching weeks, notes in the dropped weeks disappear from the lists; nothing is
 * deleted, and they come back if the weeks are added again.
 */
export function updateSemester(db: Db, semesterId: number, values: SemesterValues): void {
  db.prepare(
    "UPDATE semesters SET starts_on = ?, ends_on = ?, week_count = ? WHERE semester_id = ?",
  ).run(values.startsOn, values.endsOn, values.weekCount, semesterId);
}

// ---------- Offerings ----------

export type ProfessorOption = { id: number; name: string };

export type OfferingAdminView = {
  id: number;
  periodId: number;
  periodLabel: string;
  professorId: number | null;
  professorName: string | null;
  hasOverview: boolean;
};

export type CourseAdminView = {
  course: { id: number; code: string; title: string };
  /** Newest semester first. */
  offerings: OfferingAdminView[];
  /** Semesters the course has no offering in yet, newest first. */
  availableSemesters: { id: number; label: string }[];
  professors: ProfessorOption[];
};

export function professorOptions(catalog: Catalog): ProfessorOption[] {
  const options: ProfessorOption[] = [];
  for (const id in catalog.professorNames) {
    options.push({ id: Number(id), name: catalog.professorNames[id] });
  }
  return options.sort((a, b) => a.name.localeCompare(b.name) || a.id - b.id);
}

export function courseAdminView(
  db: Db,
  catalog: Catalog,
  courseId: number,
  today: string,
): CourseAdminView {
  const course = catalog.courseById[courseId];
  const offerings = offeringsOf(catalog, courseId);
  const used: Record<number, boolean> = {};
  const views = offerings.map((offering) => {
    used[offering.periodId] = true;
    return {
      id: offering.id,
      periodId: offering.periodId,
      periodLabel: catalog.periodById[offering.periodId].label,
      professorId: offering.professorId,
      professorName:
        offering.professorId === null
          ? null
          : (catalog.professorNames[offering.professorId] ?? null),
      hasOverview: findOverview(db, offering.id) !== null,
    };
  });
  const availableSemesters = semesterViews(catalog, today)
    .filter((semester) => !used[semester.id])
    .map((semester) => ({ id: semester.id, label: semester.label }));
  return {
    course: { id: course.id, code: course.code, title: course.title },
    offerings: views,
    availableSemesters: availableSemesters,
    professors: professorOptions(catalog),
  };
}

/** "Choose a professor" field: a known professor's ID, or empty for none. */
export function checkProfessor(
  catalog: Catalog,
  value: unknown,
): { professorId: number | null; error: string | null } {
  const choice = optionalId(value);
  if (!choice.valid || (choice.id !== null && catalog.professorNames[choice.id] === undefined)) {
    return { professorId: null, error: "Choose a professor from the list." };
  }
  return { professorId: choice.id, error: null };
}

export function createOffering(
  db: Db,
  courseId: number,
  semesterId: number,
  professorId: number | null,
): number {
  const result = db
    .prepare("INSERT INTO course_offerings (course_id, professor_id, semester_id) VALUES (?, ?, ?)")
    .run(courseId, professorId, semesterId);
  return Number(result.lastInsertRowid);
}

export function setOfferingProfessor(db: Db, offeringId: number, professorId: number | null): void {
  db.prepare("UPDATE course_offerings SET professor_id = ? WHERE offering_id = ?").run(
    professorId,
    offeringId,
  );
}

// ---------- The course overview form ----------

export type OverviewKind = "assessment" | "attendance" | "resources" | "advice";

export const OVERVIEW_KINDS: OverviewKind[] = ["assessment", "attendance", "resources", "advice"];
export const OVERVIEW_TEXT_MAX_LENGTH = 2000;
export const OVERVIEW_SOURCE_NOTE_MAX_LENGTH = 200;
export const OVERVIEW_MAX_ITEMS = 20;
const ITEM_MAX_LENGTH = 300;
const ASSESSMENT_LINE = /^(.+?)\s*[:–-]\s*(\d{1,3})\s*%?$/;

/** One text box per section, with its source and source note, as the edit form sends them. */
export type OverviewSectionForm = {
  content: string;
  source: "official" | "student";
  sourceNote: string;
};

export type OverviewForm = Record<OverviewKind, OverviewSectionForm>;

function emptySectionForm(): OverviewSectionForm {
  return { content: "", source: "official", sourceNote: "" };
}

/** The stored sections as the form shows them: assessment as "Midterm: 30" lines. */
export function overviewToForm(overview: CourseOverview | null): OverviewForm {
  const form: OverviewForm = {
    assessment: emptySectionForm(),
    attendance: emptySectionForm(),
    resources: emptySectionForm(),
    advice: emptySectionForm(),
  };
  if (overview === null) {
    return form;
  }
  overview.sections.forEach((section) => {
    let content = "";
    if (section.kind === "assessment") {
      content = section.items.map((item) => `${item.component}: ${item.weightPercent}`).join("\n");
    } else if (section.kind === "resources") {
      content = section.items.join("\n");
    } else {
      content = section.text;
    }
    form[section.kind] = {
      content: content,
      source: section.source,
      sourceNote: section.sourceNote,
    };
  });
  return form;
}

function linesOf(text: string): string[] {
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "");
}

/**
 * Turns the form into sections. Empty sections are left out; a section with content needs a
 * source note, such as "Course syllabus, Fall 2026/27". Errors are keyed "assessment.content",
 * "assessment.sourceNote" and so on.
 */
export function parseOverviewForm(body: Record<string, unknown>): {
  sections: OverviewSection[];
  errors: FieldErrors;
} {
  const errors: FieldErrors = {};
  const sections: OverviewSection[] = [];
  OVERVIEW_KINDS.forEach((kind) => {
    const raw = body[kind];
    const input = (typeof raw === "object" && raw !== null ? raw : {}) as Record<string, unknown>;
    const content = cleanText(input.content, true).replace(/\r\n/g, "\n");
    if (content === "") {
      return;
    }
    const source = input.source === "student" ? "student" : "official";
    const sourceNote = cleanText(input.sourceNote, false);
    const contentKey = `${kind}.content`;
    const noteKey = `${kind}.sourceNote`;

    const contentProblem = checkText(content, {
      min: 0,
      max: OVERVIEW_TEXT_MAX_LENGTH,
      multiline: true,
      empty: "",
      what: "text",
    });
    if (contentProblem !== null) {
      errors[contentKey] = contentProblem;
    }
    const noteProblem = checkText(sourceNote, {
      min: 1,
      max: OVERVIEW_SOURCE_NOTE_MAX_LENGTH,
      multiline: false,
      empty: "Say where this comes from, for example “Course syllabus, Fall 2026/27”.",
      what: "source",
    });
    if (noteProblem !== null) {
      errors[noteKey] = noteProblem;
    }
    if (contentProblem !== null || noteProblem !== null) {
      return;
    }

    if (kind === "assessment") {
      const items: { component: string; weightPercent: number }[] = [];
      let badLine: string | null = null;
      const lines = linesOf(content);
      let total = 0;
      for (let i = 0; i < lines.length && badLine === null; i++) {
        const match = ASSESSMENT_LINE.exec(lines[i]);
        const weight = match === null ? -1 : Number(match[2]);
        if (match === null || weight > 100 || match[1].trim().length > 120) {
          badLine = lines[i];
        } else {
          items.push({ component: match[1].trim(), weightPercent: weight });
          total += weight;
        }
      }
      if (badLine !== null) {
        errors[contentKey] = `Write one part per line, like “Midterm: 30”. Check “${badLine}”.`;
      } else if (items.length > OVERVIEW_MAX_ITEMS) {
        errors[contentKey] = `Use at most ${OVERVIEW_MAX_ITEMS} parts.`;
      } else if (total > 100) {
        errors[contentKey] = `The weights add up to ${total}%. They can't be more than 100%.`;
      } else {
        sections.push({ kind: kind, source: source, sourceNote: sourceNote, items: items });
      }
    } else if (kind === "resources") {
      const items = linesOf(content);
      if (items.length > OVERVIEW_MAX_ITEMS) {
        errors[contentKey] = `Use at most ${OVERVIEW_MAX_ITEMS} resources.`;
      } else if (items.filter((item) => item.length > ITEM_MAX_LENGTH).length > 0) {
        errors[contentKey] = `Keep each resource under ${ITEM_MAX_LENGTH} characters.`;
      } else {
        sections.push({ kind: kind, source: source, sourceNote: sourceNote, items: items });
      }
    } else {
      sections.push({ kind: kind, source: source, sourceNote: sourceNote, text: content });
    }
  });
  return { sections: sections, errors: errors };
}

/** Saves the sections; with none left, the semester has no overview any more. */
export function saveOverview(db: Db, offeringId: number, sections: OverviewSection[], now: Date) {
  const existing = db
    .prepare("SELECT offering_id FROM course_overviews WHERE offering_id = ?")
    .get(offeringId);
  if (sections.length === 0) {
    db.prepare("DELETE FROM course_overviews WHERE offering_id = ?").run(offeringId);
  } else if (existing === undefined) {
    db.prepare(
      "INSERT INTO course_overviews (offering_id, sections, updated_at) VALUES (?, ?, ?)",
    ).run(offeringId, JSON.stringify(sections), now.toISOString());
  } else {
    db.prepare(
      "UPDATE course_overviews SET sections = ?, updated_at = ? WHERE offering_id = ?",
    ).run(JSON.stringify(sections), now.toISOString(), offeringId);
  }
}
