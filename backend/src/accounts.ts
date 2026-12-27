// Student accounts: rows of the students table. Sign-in is passwordless, so password_hash
// stays empty for accounts FENSpace creates and is never read.

import type { Db } from "./database.ts";
import { can, ROLE_LABELS, toRole, type Role } from "./permissions.ts";
import { generatePublicId } from "./tokens.ts";

type StudentRow = {
  student_id: number;
  public_id: string;
  first_name: string;
  last_name: string;
  email: string;
  major_id: number;
  year_of_study: number | null;
  role: string;
  status: string;
};

/** An account. Holds the private email address, so it is never sent to other students. */
export type Account = {
  id: number;
  publicId: string;
  email: string;
  displayName: string;
  programId: number;
  yearOfStudy: number | null;
  role: Role;
  status: "active" | "suspended";
};

/** The signed-in student, as they see themselves (GET /api/auth/me). */
export type Viewer = {
  publicId: string;
  displayName: string;
  email: string;
  programId: number;
  programName: string;
  yearOfStudy: number | null;
  role: Role;
  roleLabel: string;
  canModerate: boolean;
  isAdmin: boolean;
};

export type ProgramGroup = {
  facultyId: number;
  facultyName: string;
  programs: { id: number; name: string }[];
};

const COLUMNS =
  "student_id, public_id, first_name, last_name, email, major_id, year_of_study, role, status";

/** "Amina" + "Hodžić" -> "Amina Hodžić". */
export function joinName(first: string, last: string): string {
  return [first, last]
    .map((part) => (part ?? "").trim())
    .filter((part) => part !== "")
    .join(" ");
}

/** "Amina Hodžić Begić" -> first "Amina", last "Hodžić Begić". */
export function splitDisplayName(displayName: string): { firstName: string; lastName: string } {
  const words = displayName.trim().split(" ");
  return { firstName: words[0], lastName: words.slice(1).join(" ") };
}

function toAccount(row: StudentRow): Account {
  return {
    id: row.student_id,
    publicId: row.public_id,
    email: row.email,
    displayName: joinName(row.first_name, row.last_name),
    programId: row.major_id,
    yearOfStudy: row.year_of_study,
    role: toRole(row.role),
    // Anything but an explicit "active" counts as suspended: fail closed.
    status: row.status === "active" ? "active" : "suspended",
  };
}

export function findAccountById(db: Db, id: number): Account | null {
  const row = db.prepare(`SELECT ${COLUMNS} FROM students WHERE student_id = ?`).get(id) as
    StudentRow | undefined;
  return row ? toAccount(row) : null;
}

/** The account behind a profile link. Public IDs are 16 random hex characters. */
export function findAccountByPublicId(db: Db, publicId: string): Account | null {
  if (!/^[a-f0-9]{16}$/.test(publicId)) {
    return null;
  }
  const row = db.prepare(`SELECT ${COLUMNS} FROM students WHERE public_id = ?`).get(publicId) as
    StudentRow | undefined;
  return row ? toAccount(row) : null;
}

/** Students change their own program and year; display names are corrected by an admin. */
export function updateStudyDetails(
  db: Db,
  studentId: number,
  programId: number,
  yearOfStudy: number | null,
): void {
  db.prepare("UPDATE students SET major_id = ?, year_of_study = ? WHERE student_id = ?").run(
    programId,
    yearOfStudy,
    studentId,
  );
}

export function findAccountByEmail(db: Db, email: string): Account | null {
  const row = db.prepare(`SELECT ${COLUMNS} FROM students WHERE email = ?`).get(email) as
    StudentRow | undefined;
  return row ? toAccount(row) : null;
}

/** Every account, for the admins' account search (the table is read whole, D-44). */
export function listAccounts(db: Db): Account[] {
  const rows = db.prepare(`SELECT ${COLUMNS} FROM students`).all() as StudentRow[];
  return rows.map(toAccount);
}

/** Admins give or take the moderator role; only the server command makes admins (D-41). */
export function setAccountRole(db: Db, studentId: number, role: Role): void {
  db.prepare("UPDATE students SET role = ? WHERE student_id = ?").run(role, studentId);
}

export function setAccountStatus(db: Db, studentId: number, status: "active" | "suspended"): void {
  db.prepare("UPDATE students SET status = ? WHERE student_id = ?").run(status, studentId);
}

/** Corrects a display name (students can't change their own, so nobody poses as another). */
export function renameAccount(db: Db, studentId: number, displayName: string): void {
  const name = splitDisplayName(displayName);
  db.prepare("UPDATE students SET first_name = ?, last_name = ? WHERE student_id = ?").run(
    name.firstName,
    name.lastName,
    studentId,
  );
}

export function findProgramName(db: Db, programId: number): string | null {
  const row = db.prepare("SELECT major_name FROM majors WHERE major_id = ?").get(programId) as
    { major_name: string } | undefined;
  return row ? row.major_name : null;
}

/** Programs grouped by faculty, both sorted by name, for the registration form. */
export function listProgramGroups(db: Db): ProgramGroup[] {
  const faculties = db.prepare("SELECT faculty_id, faculty_name FROM faculties").all() as {
    faculty_id: number;
    faculty_name: string;
  }[];
  const majors = db.prepare("SELECT major_id, major_name, faculty_id FROM majors").all() as {
    major_id: number;
    major_name: string;
    faculty_id: number;
  }[];

  const groups = faculties.map((faculty) => ({
    facultyId: faculty.faculty_id,
    facultyName: faculty.faculty_name,
    programs: majors
      .filter((major) => major.faculty_id === faculty.faculty_id)
      .map((major) => ({ id: major.major_id, name: major.major_name }))
      .sort((a, b) => a.name.localeCompare(b.name)),
  }));
  return groups
    .filter((group) => group.programs.length > 0)
    .sort((a, b) => a.facultyName.localeCompare(b.facultyName));
}

function isTaken(db: Db, column: "username" | "public_id", value: string): boolean {
  return db.prepare(`SELECT student_id FROM students WHERE ${column} = ?`).get(value) !== undefined;
}

/** students.username must be unique: the email's local part, with a random suffix if taken. */
function freeUsername(db: Db, email: string): string {
  const base = email.split("@")[0].slice(0, 90) || "student";
  let username = base;
  for (let attempt = 0; isTaken(db, "username", username); attempt++) {
    if (attempt === 5) {
      throw new Error("Could not find a free username for the new student.");
    }
    username = `${base}.${generatePublicId().slice(0, 6)}`;
  }
  return username;
}

function freePublicId(db: Db): string {
  for (let attempt = 0; attempt < 10; attempt++) {
    const publicId = generatePublicId();
    if (!isTaken(db, "public_id", publicId)) {
      return publicId;
    }
  }
  throw new Error("Could not find a free public ID for the new student.");
}

export type NewAccount = {
  email: string;
  displayName: string;
  programId: number;
  yearOfStudy: number | null;
};

/**
 * Creates a verified student account. If the email already has an account (two registration
 * links opened at once), that account is returned instead. better-sqlite3 runs one statement
 * at a time, so nothing can slip in between the check and the insert (D-44).
 */
export function createAccount(db: Db, input: NewAccount, now: Date): Account {
  const existing = findAccountByEmail(db, input.email);
  if (existing) {
    return existing;
  }
  const name = splitDisplayName(input.displayName);
  const timestamp = now.toISOString();
  const result = db
    .prepare(
      `INSERT INTO students (first_name, last_name, username, email, password_hash, major_id,
        year_of_study, registration_date, role, status, email_verified_at, public_id,
        activity_seen_at)
      VALUES (?, ?, ?, ?, NULL, ?, ?, ?, 'student', 'active', ?, ?, NULL)`,
    )
    .run(
      name.firstName,
      name.lastName,
      freeUsername(db, input.email),
      input.email,
      input.programId,
      input.yearOfStudy,
      timestamp,
      timestamp,
      freePublicId(db),
    );
  const account = findAccountById(db, Number(result.lastInsertRowid));
  if (!account) {
    throw new Error("The new student could not be read back.");
  }
  return account;
}

export function toViewer(account: Account, programName: string | null): Viewer {
  return {
    publicId: account.publicId,
    displayName: account.displayName,
    email: account.email,
    programId: account.programId,
    programName: programName ?? "Unknown program",
    yearOfStudy: account.yearOfStudy,
    role: account.role,
    roleLabel: ROLE_LABELS[account.role],
    canModerate: can(account.role, "moderation:review"),
    isAdmin: can(account.role, "roles:manage"),
  };
}
