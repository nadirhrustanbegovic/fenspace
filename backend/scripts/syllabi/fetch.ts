// Saves the public syllabus pages of FENSpace's courses into backend/data/syllabi/ (git-ignored),
// for `npm run syllabi:import` (D-53). Development tool, not part of the app.
//
//   npm run syllabi:fetch                Fetches what isn't saved yet.
//   npm run syllabi:fetch -- --dry-run   Only lists what it would fetch.
//
// Waits 10 seconds before every request (the site's robots.txt Crawl-delay) and never fetches
// a page twice: delete a file in data/syllabi/pages/ to fetch it again, or index.json to search
// again. The course codes come from FENSPACE_DB_FILE (default data/fenspace.db), which is only
// read.

import Database from "better-sqlite3";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { baseCode, INDEX_FILE, PAGES_DIR, statusLine, type SyllabusIndex } from "./parse.ts";

const SITE = "https://ecampus.ius.edu.ba";
const USER_AGENT = "FENSpace-syllabus-import (student project; 10 s crawl delay)";
const DELAY_MS = 10_000;
/** The site's search shows at most 10 results, so 10 means "search more precisely". */
const MAX_RESULTS = 10;

const dryRun = process.argv.includes("--dry-run");
const file = process.env.FENSPACE_DB_FILE ?? "data/fenspace.db";

const db = new Database(file, { readonly: true, fileMustExist: true });
const rows = db.prepare("SELECT course_code FROM courses").all() as { course_code: string }[];
db.close();
const ourCodes = new Set(rows.map((row) => baseCode(row.course_code)));

mkdirSync(PAGES_DIR, { recursive: true });
const index: SyllabusIndex = existsSync(INDEX_FILE)
  ? JSON.parse(readFileSync(INDEX_FILE, "utf8"))
  : { queries: {}, pages: {} };

let lastRequest = 0;

async function get(path: string): Promise<{ status: number; url: string; body: string }> {
  const wait = lastRequest + DELAY_MS - Date.now();
  if (wait > 0) {
    await new Promise((resolve) => setTimeout(resolve, wait));
  }
  lastRequest = Date.now();
  const response = await fetch(SITE + path, {
    headers: { "User-Agent": USER_AGENT },
    redirect: "follow",
  });
  return { status: response.status, url: response.url, body: await response.text() };
}

// 1. Search the site's syllabus list with each course prefix ("CS3", "MATH2", …). A search with
//    10 results may have more, so it is repeated with one more digit.
const queue = Array.from(new Set(Array.from(ourCodes, (code) => code.match(/^[A-Z]+\d?/)?.[0])))
  .filter((prefix) => prefix !== undefined)
  .sort();
let skippedSearches = 0;
for (let i = 0; i < queue.length; i++) {
  const prefix = queue[i];
  if (prefix in index.queries) {
    continue;
  }
  if (dryRun) {
    skippedSearches++;
    console.log(`would search ${prefix}`);
    continue;
  }
  const response = await get(`/syllabus/autocomplete/${encodeURIComponent(prefix)}`);
  let results: Record<string, unknown> = {};
  try {
    results =
      response.status === 200 && response.body.trim() !== "" ? JSON.parse(response.body) : {};
  } catch (error) {
    console.log(`! the search for ${prefix} didn't return JSON`);
  }
  const keys = Object.keys(results);
  keys.forEach((key) => {
    // "CS303 Software Engineering [nid:1234]"
    const match = key.match(/^(\S+)\s+(.*?)\s*\[nid:(\d+)\]$/);
    if (match) {
      index.pages[match[3]] = { code: match[1].toUpperCase(), title: match[2] };
    }
  });
  index.queries[prefix] = keys.length;
  console.log(`search ${prefix}: ${keys.length}`);
  if (keys.length >= MAX_RESULTS) {
    "0123456789".split("").forEach((digit) => queue.push(prefix + digit));
  }
  writeFileSync(INDEX_FILE, JSON.stringify(index, null, 1));
}

// 2. Download the pages of our courses.
const wanted = Object.keys(index.pages).filter((node) =>
  ourCodes.has(baseCode(index.pages[node].code)),
);
console.log(`${Object.keys(index.pages).length} syllabi found, ${wanted.length} for our courses`);
let missing = 0;
for (let i = 0; i < wanted.length; i++) {
  const node = wanted[i];
  const page = PAGES_DIR + node + ".html";
  if (existsSync(page)) {
    continue;
  }
  missing++;
  if (dryRun) {
    console.log(`would fetch ${index.pages[node].code} (node ${node})`);
    continue;
  }
  const response = await get(`/node/${node}`);
  writeFileSync(page, statusLine(response.status, response.url) + response.body);
  console.log(`page ${index.pages[node].code} (node ${node}): HTTP ${response.status}`);
}

if (dryRun) {
  const requests = skippedSearches + missing;
  console.log(
    `Dry run: ${skippedSearches} searches (maybe more after them) and ${missing} pages to fetch, ` +
      `about ${Math.ceil((requests * DELAY_MS) / 60000)} min.`,
  );
} else {
  console.log(missing === 0 ? "Every page was already saved." : `Saved ${missing} pages.`);
}
