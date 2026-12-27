// Opens the SQLite database and creates the tables (D-43).
//
// Table and column names follow the team's MySQL database, so data copies over one to one.
// Only the column rules from the course are used: INTEGER, TEXT, PRIMARY KEY, AUTOINCREMENT
// and NOT NULL. Allowed values (for example a note's visibility), "once per student" rules and
// links between tables are checked in the backend code instead.
//
// - Dates and times are ISO 8601 text: "2026-12-23T10:15:00.000Z" (dates only: "2026-12-23").
// - JSON values (course overview sections, audit details) are stored as text.

import Database from "better-sqlite3";

export type Db = Database.Database;

const TABLES = [
  `CREATE TABLE IF NOT EXISTS faculties (
    faculty_id INTEGER PRIMARY KEY AUTOINCREMENT,
    faculty_name TEXT NOT NULL,
    faculty_code TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS majors (
    major_id INTEGER PRIMARY KEY AUTOINCREMENT,
    major_name TEXT NOT NULL,
    faculty_id INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS courses (
    course_id INTEGER PRIMARY KEY AUTOINCREMENT,
    course_name TEXT NOT NULL,
    course_code TEXT
  )`,
  // Which courses belong to which study program. A course can be in several.
  `CREATE TABLE IF NOT EXISTS major_courses (
    major_course_id INTEGER PRIMARY KEY AUTOINCREMENT,
    major_id INTEGER NOT NULL,
    course_id INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS professors (
    professor_id INTEGER PRIMARY KEY AUTOINCREMENT,
    first_name TEXT NOT NULL,
    last_name TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS semesters (
    semester_id INTEGER PRIMARY KEY AUTOINCREMENT,
    semester_name TEXT,
    academic_year TEXT,
    starts_on TEXT,
    ends_on TEXT,
    week_count INTEGER
  )`,
  // A course taught in one semester, optionally by a known professor.
  `CREATE TABLE IF NOT EXISTS course_offerings (
    offering_id INTEGER PRIMARY KEY AUTOINCREMENT,
    course_id INTEGER,
    professor_id INTEGER,
    semester_id INTEGER
  )`,
  // One row per offering; sections is a JSON array (assessment, attendance, resources, advice).
  `CREATE TABLE IF NOT EXISTS course_overviews (
    offering_id INTEGER PRIMARY KEY,
    sections TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  // role: student | moderator | admin. status: active | suspended.
  // public_id is the random 16-character ID used in profile links, never the account number.
  `CREATE TABLE IF NOT EXISTS students (
    student_id INTEGER PRIMARY KEY AUTOINCREMENT,
    first_name TEXT NOT NULL,
    last_name TEXT NOT NULL,
    username TEXT NOT NULL,
    email TEXT NOT NULL,
    password_hash TEXT,
    major_id INTEGER NOT NULL,
    year_of_study INTEGER,
    registration_date TEXT,
    role TEXT NOT NULL,
    status TEXT NOT NULL,
    email_verified_at TEXT,
    public_id TEXT NOT NULL,
    activity_seen_at TEXT
  )`,
  // visibility (notes, questions, answers, replies): visible | hidden | removed.
  `CREATE TABLE IF NOT EXISTS notes (
    note_id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    file_path TEXT NOT NULL,
    file_type TEXT NOT NULL,
    file_name TEXT NOT NULL,
    file_size INTEGER NOT NULL,
    upload_date TEXT,
    student_id INTEGER NOT NULL,
    offering_id INTEGER NOT NULL,
    week_number INTEGER NOT NULL,
    description TEXT,
    visibility TEXT NOT NULL,
    updated_at TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS note_likes (
    like_id INTEGER PRIMARY KEY AUTOINCREMENT,
    note_id INTEGER NOT NULL,
    student_id INTEGER NOT NULL,
    created_at TEXT
  )`,
  // kind: faq | discussion.
  `CREATE TABLE IF NOT EXISTS questions (
    question_id INTEGER PRIMARY KEY AUTOINCREMENT,
    note_id INTEGER,
    course_id INTEGER,
    offering_id INTEGER,
    kind TEXT NOT NULL,
    student_id INTEGER NOT NULL,
    question TEXT,
    details TEXT,
    created_at TEXT,
    accepted_answer_id INTEGER,
    accepted_at TEXT,
    promoted_at TEXT,
    promoted_by INTEGER,
    visibility TEXT NOT NULL,
    updated_at TEXT,
    locked_at TEXT,
    locked_by INTEGER
  )`,
  `CREATE TABLE IF NOT EXISTS question_likes (
    like_id INTEGER PRIMARY KEY AUTOINCREMENT,
    question_id INTEGER NOT NULL,
    student_id INTEGER NOT NULL,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS answers (
    answer_id INTEGER PRIMARY KEY AUTOINCREMENT,
    question_id INTEGER NOT NULL,
    student_id INTEGER NOT NULL,
    offering_id INTEGER,
    answer_text TEXT,
    created_at TEXT,
    visibility TEXT NOT NULL,
    updated_at TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS answer_likes (
    like_id INTEGER PRIMARY KEY AUTOINCREMENT,
    answer_id INTEGER NOT NULL,
    student_id INTEGER NOT NULL,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS replies (
    reply_id INTEGER PRIMARY KEY AUTOINCREMENT,
    answer_id INTEGER NOT NULL,
    student_id INTEGER NOT NULL,
    reply_text TEXT NOT NULL,
    visibility TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS reply_likes (
    like_id INTEGER PRIMARY KEY AUTOINCREMENT,
    reply_id INTEGER NOT NULL,
    student_id INTEGER NOT NULL,
    created_at TEXT NOT NULL
  )`,
  // score: 1 (easy) to 5 (hard), one rating per student, offering and professor.
  `CREATE TABLE IF NOT EXISTS difficulty_ratings (
    rating_id INTEGER PRIMARY KEY AUTOINCREMENT,
    offering_id INTEGER NOT NULL,
    professor_id INTEGER NOT NULL,
    student_id INTEGER NOT NULL,
    score INTEGER NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS course_follows (
    follow_id INTEGER PRIMARY KEY AUTOINCREMENT,
    student_id INTEGER NOT NULL,
    course_id INTEGER NOT NULL,
    created_at TEXT NOT NULL
  )`,
  // target_type: note | question | answer | reply.
  // reason: inaccurate | inappropriate | copyright | sensitive | other.
  // status: open | resolved | dismissed. One open report per student and item.
  `CREATE TABLE IF NOT EXISTS reports (
    report_id INTEGER PRIMARY KEY AUTOINCREMENT,
    target_type TEXT NOT NULL,
    target_id INTEGER NOT NULL,
    reporter_id INTEGER NOT NULL,
    reason TEXT NOT NULL,
    details TEXT,
    status TEXT NOT NULL,
    created_at TEXT NOT NULL,
    resolved_at TEXT,
    resolved_by INTEGER
  )`,
  // Append-only record of moderator and admin actions. actor_id is empty for server commands.
  `CREATE TABLE IF NOT EXISTS audit_log (
    audit_id INTEGER PRIMARY KEY AUTOINCREMENT,
    actor_id INTEGER,
    action TEXT NOT NULL,
    target_type TEXT NOT NULL,
    target_id TEXT NOT NULL,
    reason TEXT,
    details TEXT,
    created_at TEXT NOT NULL
  )`,

  // ---- Tables only FENSpace uses (not in the team's MySQL database) ----

  // Emailed one-time links. Only a SHA-256 hash of each link's token is stored.
  // purpose: sign-in | register. A registration link carries the details the student
  // entered; the account is only created when the link is opened.
  `CREATE TABLE IF NOT EXISTS auth_links (
    link_id INTEGER PRIMARY KEY AUTOINCREMENT,
    token_hash TEXT NOT NULL,
    email TEXT NOT NULL,
    purpose TEXT NOT NULL,
    display_name TEXT,
    major_id INTEGER,
    year_of_study INTEGER,
    redirect_to TEXT,
    created_at TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    used_at TEXT
  )`,
  // Signed-in browsers. The cookie holds the token; only its hash is stored here.
  `CREATE TABLE IF NOT EXISTS sessions (
    session_id INTEGER PRIMARY KEY AUTOINCREMENT,
    token_hash TEXT NOT NULL,
    student_id INTEGER NOT NULL,
    created_at TEXT NOT NULL,
    expires_at TEXT NOT NULL
  )`,
  // Development only: emails are stored here instead of being sent.
  `CREATE TABLE IF NOT EXISTS dev_mailbox (
    message_id INTEGER PRIMARY KEY AUTOINCREMENT,
    to_email TEXT NOT NULL,
    subject TEXT NOT NULL,
    body TEXT NOT NULL,
    link TEXT,
    sent_at TEXT NOT NULL
  )`,
  // PDFs that were uploaded but aren't part of a note yet (D-48). The upload form sends the
  // file first and the note's details second; unused uploads expire after an hour.
  `CREATE TABLE IF NOT EXISTS pending_uploads (
    upload_id INTEGER PRIMARY KEY AUTOINCREMENT,
    student_id INTEGER NOT NULL,
    file_path TEXT NOT NULL,
    file_name TEXT NOT NULL,
    file_size INTEGER NOT NULL,
    created_at TEXT NOT NULL,
    expires_at TEXT NOT NULL
  )`,
];

/**
 * The tables that mirror the team's MySQL database (copied by `npm run db:copy`), in an order
 * where each table only refers to tables listed before it. auth_links, sessions, dev_mailbox
 * and pending_uploads are FENSpace's own and are not copied.
 */
export const TABLE_NAMES = [
  "faculties",
  "majors",
  "courses",
  "major_courses",
  "professors",
  "semesters",
  "course_offerings",
  "course_overviews",
  "students",
  "notes",
  "note_likes",
  "questions",
  "question_likes",
  "answers",
  "answer_likes",
  "replies",
  "reply_likes",
  "difficulty_ratings",
  "course_follows",
  "reports",
  "audit_log",
];

export function createTables(db: Db): void {
  TABLES.forEach((sql) => {
    db.exec(sql);
  });
}

/** Opens (or creates) the database file. Use ":memory:" for a throwaway database in tests. */
export function openDatabase(file: string): Db {
  const db = new Database(file);
  createTables(db);
  return db;
}
