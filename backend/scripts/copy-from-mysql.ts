// Copies the local MySQL copy (fenspace_dev) into the SQLite database file (D-43).
// MySQL is only read. Development tool, not part of the app.
//
//   npm run db:copy                Refuses if the SQLite file already has data.
//   npm run db:copy -- --replace   Empties the SQLite tables first.
//
// Reads FENSPACE_DATABASE_URL from ../.env.local and FENSPACE_DB_FILE (default data/fenspace.db).

import mysql from "mysql2/promise";
import { openDatabase, TABLE_NAMES, type Db } from "../src/database.ts";

type Row = Record<string, unknown>;

/**
 * Columns copied from each MySQL table. major_courses and course_follows have no single ID
 * column in MySQL, so SQLite numbers their rows itself. reports.open_marker (a MySQL-only
 * helper column) and the fenspace_migrations table are left out.
 */
export const COLUMNS: Record<string, string[]> = {
  faculties: ["faculty_id", "faculty_name", "faculty_code"],
  majors: ["major_id", "major_name", "faculty_id"],
  courses: ["course_id", "course_name", "course_code"],
  major_courses: ["major_id", "course_id"],
  professors: ["professor_id", "first_name", "last_name"],
  semesters: [
    "semester_id",
    "semester_name",
    "academic_year",
    "starts_on",
    "ends_on",
    "week_count",
  ],
  course_offerings: ["offering_id", "course_id", "professor_id", "semester_id"],
  course_overviews: ["offering_id", "sections", "updated_at"],
  students: [
    "student_id",
    "first_name",
    "last_name",
    "username",
    "email",
    "password_hash",
    "major_id",
    "year_of_study",
    "registration_date",
    "role",
    "status",
    "email_verified_at",
    "public_id",
    "activity_seen_at",
  ],
  notes: [
    "note_id",
    "title",
    "file_path",
    "file_type",
    "file_name",
    "file_size",
    "upload_date",
    "student_id",
    "offering_id",
    "week_number",
    "description",
    "visibility",
    "updated_at",
  ],
  note_likes: ["like_id", "note_id", "student_id", "created_at"],
  questions: [
    "question_id",
    "note_id",
    "course_id",
    "offering_id",
    "kind",
    "student_id",
    "question",
    "details",
    "created_at",
    "accepted_answer_id",
    "accepted_at",
    "promoted_at",
    "promoted_by",
    "visibility",
    "updated_at",
    "locked_at",
    "locked_by",
  ],
  question_likes: ["like_id", "question_id", "student_id", "created_at"],
  answers: [
    "answer_id",
    "question_id",
    "student_id",
    "offering_id",
    "answer_text",
    "created_at",
    "visibility",
    "updated_at",
  ],
  answer_likes: ["like_id", "answer_id", "student_id", "created_at"],
  replies: [
    "reply_id",
    "answer_id",
    "student_id",
    "reply_text",
    "visibility",
    "created_at",
    "updated_at",
  ],
  reply_likes: ["like_id", "reply_id", "student_id", "created_at"],
  difficulty_ratings: [
    "rating_id",
    "offering_id",
    "professor_id",
    "student_id",
    "score",
    "created_at",
    "updated_at",
  ],
  course_follows: ["student_id", "course_id", "created_at"],
  reports: [
    "report_id",
    "target_type",
    "target_id",
    "reporter_id",
    "reason",
    "details",
    "status",
    "created_at",
    "resolved_at",
    "resolved_by",
  ],
  audit_log: [
    "audit_id",
    "actor_id",
    "action",
    "target_type",
    "target_id",
    "reason",
    "details",
    "created_at",
  ],
};

const MYSQL_DATETIME = /^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}:\d{2})$/;

/**
 * Converts one MySQL value for SQLite. The connection returns dates as text; the app stores
 * date-times in UTC, so "2026-12-22 10:00:00" becomes "2026-12-22T10:00:00.000Z". Dates
 * ("2026-12-22") stay as they are. JSON columns arrive as objects and are stored as text.
 */
export function toSqliteValue(value: unknown): string | number | null {
  if (value === null || value === undefined) {
    return null;
  }
  if (typeof value === "string") {
    return value.replace(MYSQL_DATETIME, "$1T$2.000Z");
  }
  if (typeof value === "number") {
    return value;
  }
  if (typeof value === "bigint") {
    return Number(value);
  }
  if (typeof value === "boolean") {
    return value ? 1 : 0;
  }
  return JSON.stringify(value);
}

function countRows(db: Db, table: string): number {
  return db.prepare(`SELECT * FROM ${table}`).all().length;
}

async function main(): Promise<void> {
  const url = process.env.FENSPACE_DATABASE_URL;
  if (!url) {
    throw new Error("FENSPACE_DATABASE_URL is not set (expected in the repository's .env.local).");
  }
  const databaseName = new URL(url).pathname.replace("/", "");
  if (!databaseName.endsWith("_dev")) {
    throw new Error(`Refusing to copy from "${databaseName}": only databases ending in _dev.`);
  }

  const replace = process.argv.includes("--replace");
  const file = process.env.FENSPACE_DB_FILE ?? "data/fenspace.db";
  const db = openDatabase(file);
  if (countRows(db, "courses") > 0 && !replace) {
    throw new Error(`${file} already has data. Run with --replace to empty it first.`);
  }

  const connection = await mysql.createConnection({ uri: url, dateStrings: true });
  const data: Record<string, Row[]> = {};
  try {
    for (let i = 0; i < TABLE_NAMES.length; i++) {
      const table = TABLE_NAMES[i];
      const result = await connection.query(`SELECT ${COLUMNS[table].join(", ")} FROM ${table}`);
      data[table] = result[0] as Row[];
    }
  } finally {
    await connection.end();
  }

  db.exec("BEGIN");
  try {
    if (replace) {
      TABLE_NAMES.forEach((table) => {
        db.prepare(`DELETE FROM ${table}`).run();
      });
    }
    TABLE_NAMES.forEach((table) => {
      const columns = COLUMNS[table];
      const placeholders = columns.map(() => "?").join(", ");
      const insert = db.prepare(
        `INSERT INTO ${table} (${columns.join(", ")}) VALUES (${placeholders})`,
      );
      data[table].forEach((row) => {
        insert.run(columns.map((column) => toSqliteValue(row[column])));
      });
    });
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }

  console.log(`Copied ${databaseName} into ${file}:`);
  TABLE_NAMES.forEach((table) => {
    console.log(`  ${table}: ${countRows(db, table)}`);
  });
  db.close();
}

if (import.meta.main) {
  main().catch((error) => {
    console.error(String(error));
    process.exitCode = 1;
  });
}
