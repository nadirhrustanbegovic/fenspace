// Reads a saved page from the university's public syllabus site (ecampus.ius.edu.ba) into
// plain values. Shared by `npm run syllabi:fetch` and `npm run syllabi:import` (D-53).
// Development tool, not part of the app.

import { fileURLToPath } from "node:url";

/** Where fetch.ts saves the pages: backend/data/syllabi/ (git-ignored, like the database). */
export const CACHE_DIR = fileURLToPath(new URL("../../data/syllabi/", import.meta.url));
export const INDEX_FILE = CACHE_DIR + "index.json";
export const PAGES_DIR = CACHE_DIR + "pages/";
export const REPORT_FILE = CACHE_DIR + "report.json";

/** The site's search results and which searches were already made. */
export type SyllabusIndex = {
  /** Search prefix -> number of results. */
  queries: Record<string, number>;
  /** Page number on the site ("node") -> the course it is for. */
  pages: Record<string, { code: string; title: string }>;
};

export type Syllabus = {
  /** HTTP status of the download, saved by fetch.ts in the first line of the file. */
  status: number;
  code: string | null;
  /** As on the page, for example "2026 - 2027". */
  academicYear: string | null;
  /** For example "Fall". */
  semester: string | null;
  title: string;
  /** For example "Sep 1, 2026". */
  lastUpdated: string | null;
  lecturers: string[];
  assessment: { component: string; weightPercent: number }[];
  required: string[];
  recommended: string[];
  attendance: string | null;
};

/** The first line fetch.ts writes in front of every saved page. */
export function statusLine(status: number, url: string): string {
  return `<!-- status ${status} url ${url} -->\n`;
}

/** The part of a course code that syllabus pages use: "cs303-l" -> "CS303". */
export function baseCode(code: string): string {
  return code.trim().toUpperCase().replace(/-.*$/, "");
}

const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  ndash: "–",
  mdash: "—",
  rsquo: "’",
  lsquo: "‘",
  ldquo: "“",
  rdquo: "”",
};

function decodeEntity(match: string, entity: string): string {
  if (entity[0] === "#") {
    const hex = entity[1].toLowerCase() === "x";
    return String.fromCodePoint(hex ? parseInt(entity.slice(2), 16) : Number(entity.slice(1)));
  }
  return ENTITIES[entity.toLowerCase()] ?? match;
}

/** HTML -> text with line breaks kept. */
export function htmlToText(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&(#x?[0-9a-f]+|\w+);/gi, decodeEntity)
    .replace(/[ \t\u00a0]+/g, " ")
    .replace(/\s*\n\s*/g, "\n")
    .trim();
}

/** HTML -> text on one line. */
function oneLine(html: string): string {
  return htmlToText(html).replace(/\s+/g, " ").trim();
}

/** The value next to a label in the page's info box ("Course Code", "Semester", …). */
function infoValue(html: string, label: string): string | null {
  const pattern = new RegExp(
    `info-item-label">\\s*${label}\\s*</div>\\s*<div class="info-item-value">([\\s\\S]*?)</div>`,
    "i",
  );
  const match = html.match(pattern);
  return match ? oneLine(match[1]) : null;
}

/** Splits a numbered book list ("1. … 2. …" or "R1: … R2: …") into its entries. */
function splitList(text: string): string[] {
  const flat = text.replace(/\s+/g, " ").trim();
  if (flat === "") {
    return [];
  }
  const parts = flat
    .split(/(?:^|\s)(?:R\d{1,2}\s*[:.)-]|\d{1,2}\s*[.)])\s+(?=\S)/)
    .map((part) => part.trim().replace(/[;,]\s*$/, ""))
    .filter((part) => part.length > 3);
  return parts.length > 0 ? parts : [flat];
}

export function parseSyllabus(raw: string): Syllabus {
  const html = raw
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<!--(?! status)[\s\S]*?-->/g, "");

  const lecturers: string[] = [];
  const cards = html.matchAll(
    /info-card-title">([^<]*)<\/h4>\s*<p class="info-card-subtitle">\s*([^<]*?)\s*<\/p>/gi,
  );
  for (const card of cards) {
    const name = oneLine(card[1]);
    if (/lecturer/i.test(card[2]) && name !== "" && !lecturers.includes(name)) {
      lecturers.push(name);
    }
  }

  // The assessment block runs from its heading to the ECTS table that follows it.
  const start = html.indexOf('id="courseAssessment"');
  const end = start === -1 ? -1 : html.indexOf('id="courseECTSCalculation"', start);
  const block = start === -1 ? "" : html.slice(start, end === -1 ? start + 40000 : end);
  const assessment = Array.from(
    block.matchAll(/criteria-percent">\s*(\d{1,3})\s*%[\s\S]*?<h5>([\s\S]*?)<\/h5>/gi),
  ).map((match) => ({ component: oneLine(match[2]), weightPercent: Number(match[1]) }));

  const required = html.match(/Required Textbook\s*<\/h5>([\s\S]*?)<\/div>/i)?.[1];
  const recommended = html.match(/Additional Literature\s*<\/h5>([\s\S]*?)<\/div>/i)?.[1];
  const attendance = html.match(/Attendance Policy\s*<\/h4>\s*<p>([\s\S]*?)<\/p>/i)?.[1];

  return {
    status: Number(raw.match(/^<!-- status (\d+)/)?.[1] ?? 200),
    code: infoValue(html, "Course Code"),
    academicYear: infoValue(html, "Academic Year"),
    semester: infoValue(html, "Semester"),
    title: oneLine(html.match(/<h1[^>]*>[\s\S]*?<span>([\s\S]*?)<\/span>\s*<\/h1>/i)?.[1] ?? ""),
    lastUpdated: html.match(/Last Update on ([A-Z][a-z]{2} \d{1,2}, \d{4})/)?.[1] ?? null,
    lecturers: lecturers,
    assessment: assessment,
    required: required ? splitList(htmlToText(required)) : [],
    recommended: recommended ? splitList(htmlToText(recommended)) : [],
    attendance: attendance ? oneLine(attendance) : null,
  };
}
