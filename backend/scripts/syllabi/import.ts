// Copies facts from the saved syllabus pages (`npm run syllabi:fetch`) into the SQLite database:
// course overviews (assessment, attendance, books) and missing professors of one semester's
// offerings (D-51, D-53). Development tool, not part of the app.
//
//   npm run syllabi:import                       Dry run: only writes the report.
//   npm run syllabi:import -- --write            Saves a backup of the file, then imports.
//   npm run syllabi:import -- --write --replace  Also replaces overviews that differ.
//
// --semester Fall and --year 2026/2027 (the defaults) pick the semester. Works on
// FENSPACE_DB_FILE (default data/fenspace.db). Only facts are copied (D-41): never contact
// details, and a lecturer only when the name matches exactly one professor in the database. An
// offering's existing professor is never changed. Every change is written to the audit log as
// made by the server command. The full report is saved in data/syllabi/report.json.

import Database from "better-sqlite3";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { recordAudit } from "../../src/audit.ts";
import { saveOverview, setOfferingProfessor } from "../../src/catalog-admin.ts";
import { parseOverviewSections, type OverviewSection } from "../../src/overviews.ts";
import { PAGES_DIR, parseSyllabus, REPORT_FILE, type Syllabus } from "./parse.ts";

/** Used instead of the usual "adhere to the attendance requirements" sentence. */
const STANDARD_ATTENDANCE =
  "Attendance follows the IUS Study Rules and Regulations: excessive absences, excused or not, " +
  "can affect your assessment eligibility. Labs and other mandatory sessions require attendance " +
  "unless you are formally exempted.";
const CONTACT_DETAILS = /[\w.%+-]+@[\w-]+\.[\w.-]+|\+\d{3}[\s-]?\d/;

/** The value after --name on the command line, or null. */
function option(name: string): string | null {
  const args = process.argv.slice(2);
  const index = args.indexOf(`--${name}`);
  return index !== -1 && index + 1 < args.length ? args[index + 1] : null;
}

const write = process.argv.includes("--write");
const replace = process.argv.includes("--replace");
const semesterName = option("semester") ?? "Fall";
const academicYear = option("year") ?? "2026/2027";
const file = process.env.FENSPACE_DB_FILE ?? "data/fenspace.db";

const years = academicYear.match(/^(\d{4})\/(\d{4})$/);
if (!years) {
  console.error("Give the year as --year 2026/2027");
  process.exit(1);
}
/** How syllabus pages write the year: "2026 - 2027". */
const pageYear = `${years[1]} - ${years[2]}`;
const sourceNotePrefix = `Course syllabus, ${semesterName} ${years[1]}/${years[2].slice(2)}`;

if (!existsSync(PAGES_DIR)) {
  console.error("No saved syllabus pages. Run npm run syllabi:fetch first.");
  process.exit(1);
}

const db = new Database(file, { readonly: !write, fileMustExist: true });
const semesters = db
  .prepare("SELECT semester_id FROM semesters WHERE semester_name = ? AND academic_year = ?")
  .all(semesterName, academicYear) as { semester_id: number }[];
if (semesters.length !== 1) {
  console.error(`${file} has no semester "${semesterName} ${academicYear}".`);
  process.exit(1);
}

type Offering = {
  code: string;
  courseName: string;
  offeringId: number;
  professorId: number | null;
};
type Professor = { professor_id: number; first_name: string; last_name: string };

const offerings = db
  .prepare(
    `SELECT UPPER(c.course_code) AS code, c.course_name AS courseName, o.offering_id AS offeringId,
      o.professor_id AS professorId
    FROM courses c JOIN course_offerings o ON o.course_id = c.course_id
    WHERE o.semester_id = ?`,
  )
  .all(semesters[0].semester_id) as Offering[];
const professors = db
  .prepare("SELECT professor_id, first_name, last_name FROM professors")
  .all() as Professor[];
const overviews = new Map<number, string>();
(
  db.prepare("SELECT offering_id, sections FROM course_overviews").all() as {
    offering_id: number;
    sections: string;
  }[]
).forEach((row) => overviews.set(row.offering_id, row.sections));

const report = {
  pages: 0,
  failed: [] as string[],
  otherSemester: [] as string[],
  noCourse: [] as string[],
  ambiguous: [] as string[],
  imported: [] as string[],
  unchanged: [] as string[],
  keptExisting: [] as string[],
  badAssessment: [] as string[],
  contactDetails: [] as string[],
  rejected: [] as string[],
  unknownLecturer: [] as string[],
  multiLecturer: [] as string[],
  professorConflict: [] as string[],
  nonStandardAttendance: [] as string[],
  noSyllabus: [] as string[],
};

// 1. The latest syllabus of the semester for each course code.
const best = new Map<string, Syllabus & { code: string }>();
readdirSync(PAGES_DIR)
  .filter((name) => name.endsWith(".html"))
  .forEach((name) => {
    report.pages++;
    const page = parseSyllabus(readFileSync(PAGES_DIR + name, "utf8"));
    const code = (page.code ?? "").toUpperCase();
    if (page.status !== 200 || code === "") {
      report.failed.push(`node ${name.slice(0, -5)}: HTTP ${page.status}`);
      return;
    }
    if (page.academicYear !== pageYear || page.semester !== semesterName) {
      report.otherSemester.push(`${code}: ${page.semester ?? "?"} ${page.academicYear ?? "?"}`);
      return;
    }
    const previous = best.get(code);
    if (!previous || updatedTime(page) > updatedTime(previous)) {
      best.set(code, { ...page, code: code });
    }
  });

function updatedTime(page: Syllabus): number {
  return page.lastUpdated ? Date.parse(page.lastUpdated) : 0;
}

/** Lowercase letters and single spaces only, so "Ćosić" matches "Cosic". */
function fold(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/ı/g, "i")
    .toLowerCase()
    .replace(/[^a-z ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** The one professor whose last name ends the name and whose first names all appear in it. */
function matchProfessor(name: string): Professor | null {
  const folded = fold(name);
  const words = folded.split(" ");
  const hits = professors.filter(
    (professor) =>
      folded.endsWith(" " + fold(professor.last_name)) &&
      fold(professor.first_name)
        .split(" ")
        .every((word) => words.includes(word)),
  );
  return hits.length === 1 ? hits[0] : null;
}

function tidy(text: string): string {
  return text
    .replace(/\bElsevir\b/g, "Elsevier")
    .replace(/\bEnginerring\b/g, "Engineering")
    .replace(/\s+/g, " ")
    .trim();
}

function clip(text: string, max: number): string {
  return text.length > max ? text.slice(0, max - 1).trimEnd() + "…" : text;
}

/** False (and noted in the report) when the text holds an email address or phone number. */
function noContactDetails(code: string, text: string): boolean {
  if (CONTACT_DETAILS.test(text)) {
    report.contactDetails.push(`${code}: ${clip(text, 80)}`);
    return false;
  }
  return true;
}

function sectionsFor(code: string, page: Syllabus): OverviewSection[] {
  const sourceNote = clip(
    sourceNotePrefix + (page.lastUpdated ? ` (updated ${page.lastUpdated})` : ""),
    200,
  );
  const sections: OverviewSection[] = [];

  const total = page.assessment.reduce((sum, item) => sum + item.weightPercent, 0);
  if (page.assessment.length > 0 && total === 100 && page.assessment.length <= 20) {
    sections.push({
      kind: "assessment",
      source: "official",
      sourceNote: sourceNote,
      items: page.assessment.map((item) => ({
        component: clip(tidy(item.component), 120),
        weightPercent: item.weightPercent,
      })),
    });
  } else if (page.assessment.length > 0) {
    report.badAssessment.push(`${code}: ${page.assessment.length} components, total ${total}%`);
  }

  if (page.attendance) {
    const standard =
      /adhere to the attendance requirements/i.test(page.attendance) && !/\d/.test(page.attendance);
    if (!standard) {
      report.nonStandardAttendance.push(`${code}: ${clip(page.attendance, 160)}`);
    }
    const text = standard ? STANDARD_ATTENDANCE : clip(tidy(page.attendance), 600);
    if (noContactDetails(code, text)) {
      sections.push({ kind: "attendance", source: "official", sourceNote: sourceNote, text: text });
    }
  }

  const books = page.required
    .map((book) => `Required: ${clip(tidy(book), 250)}`)
    .concat(page.recommended.map((book) => `Recommended: ${clip(tidy(book), 250)}`))
    .filter((book) => noContactDetails(code, book))
    .slice(0, 20);
  let length = 0;
  const kept = books.filter((book) => {
    length += book.length + 1;
    return length <= 2000;
  });
  if (kept.length > 0) {
    sections.push({ kind: "resources", source: "official", sourceNote: sourceNote, items: kept });
  }

  // Keep only what the app itself would show.
  const accepted = parseOverviewSections(JSON.stringify(sections));
  if (accepted.length !== sections.length) {
    report.rejected.push(`${code}: the app accepts ${accepted.length} of ${sections.length}`);
  }
  return accepted;
}

// 2. What to change for each course.
type Change = {
  code: string;
  offering: Offering;
  sections: OverviewSection[] | null;
  professor: Professor | null;
};
const changes: Change[] = [];
best.forEach((page, code) => {
  const targets = offerings.filter((offering) => offering.code === code);
  if (targets.length === 0) {
    report.noCourse.push(`${code} ${page.title}`);
    return;
  }
  if (targets.length > 1) {
    report.ambiguous.push(`${code}: ${targets.length} offerings share this code`);
    return;
  }
  const offering = targets[0];

  let sections: OverviewSection[] | null = sectionsFor(code, page);
  const existing = overviews.get(offering.offeringId);
  if (sections.length === 0) {
    sections = null;
  } else if (existing !== undefined) {
    if (JSON.stringify(parseOverviewSections(existing)) === JSON.stringify(sections)) {
      report.unchanged.push(code);
      sections = null;
    } else if (!replace) {
      report.keptExisting.push(`${code}: has a different overview (use --replace)`);
      sections = null;
    }
  }

  // The first lecturer found in the database, if the offering has no professor yet.
  if (page.lecturers.length > 1) {
    report.multiLecturer.push(`${code}: ${page.lecturers.join(", ")}`);
  }
  const matches = page.lecturers
    .map((name) => {
      const match = matchProfessor(name);
      if (match === null) {
        report.unknownLecturer.push(`${code}: ${name}`);
      }
      return match;
    })
    .filter((match) => match !== null);
  let professor = matches.length > 0 ? matches[0] : null;
  if (professor !== null && offering.professorId !== null) {
    if (offering.professorId !== professor.professor_id) {
      report.professorConflict.push(
        `${code}: the offering has professor ${offering.professorId}, the syllabus names ` +
          `${professor.first_name} ${professor.last_name}`,
      );
    }
    professor = null;
  }

  if (sections === null && professor === null) {
    return;
  }
  changes.push({ code: code, offering: offering, sections: sections, professor: professor });
  const parts: string[] = [];
  if (sections !== null) {
    const kinds = sections.map((section) => section.kind).join(", ");
    parts.push(existing === undefined ? kinds : `${kinds} (overview replaced)`);
  }
  if (professor !== null) {
    parts.push(`professor ${professor.first_name} ${professor.last_name}`);
  }
  report.imported.push(`${code} ${offering.courseName}: ${parts.join(" · ")}`);
});
offerings.forEach((offering) => {
  if (!best.has(offering.code)) {
    report.noSyllabus.push(`${offering.code} ${offering.courseName}`);
  }
});

// 3. Write, in one transaction, after a backup.
if (write && changes.length > 0) {
  const stamp = new Date().toISOString().replace(/[-:]/g, "").replace("T", "-").slice(0, 15);
  const backup = file.replace(/\.db$/, "") + `.before-syllabus-import-${stamp}.db`;
  await db.backup(backup);
  console.log(`Backup saved: ${backup}`);
  const now = new Date();
  db.transaction(() => {
    changes.forEach((change) => {
      const offeringId = change.offering.offeringId;
      if (change.sections !== null) {
        saveOverview(db, offeringId, change.sections, now);
        recordAudit(
          db,
          {
            actorId: null,
            action: "overview.update",
            targetType: "offering",
            targetId: offeringId,
            reason: "Imported from the official course syllabus",
            details: {
              course: change.code,
              sections: change.sections.map((section) => section.kind).join(", "),
              via: "syllabus import",
            },
          },
          now,
        );
      }
      if (change.professor !== null) {
        setOfferingProfessor(db, offeringId, change.professor.professor_id);
        recordAudit(
          db,
          {
            actorId: null,
            action: "offering.update",
            targetType: "offering",
            targetId: offeringId,
            reason: "Lecturer named in the official course syllabus",
            details: {
              course: change.code,
              from: null,
              to: change.professor.professor_id,
              via: "syllabus import",
            },
          },
          now,
        );
      }
    });
  })();
}
db.close();

writeFileSync(REPORT_FILE, JSON.stringify(report, null, 1));
const counts: string[] = [];
Object.entries(report).forEach(([name, value]) => {
  counts.push(`${name} ${typeof value === "number" ? value : value.length}`);
});
console.log(counts.join(", "));
const overviewCount = changes.filter((change) => change.sections !== null).length;
const professorCount = changes.filter((change) => change.professor !== null).length;
console.log(
  `${write ? "Imported" : "Dry run, nothing written"}: ${overviewCount} overviews, ` +
    `${professorCount} professors. Report: ${REPORT_FILE}`,
);
