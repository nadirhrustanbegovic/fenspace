import "server-only";
import { randomBytes } from "node:crypto";
import { normalizeEmail } from "@/domain/email";
import type { Account, AccountStatus, Role, UserId } from "@/domain/identity";
import { DuplicateEmailError, type AccountRepository, type NewAccount } from "@/server/ports";
import type { Db } from "./db";
import {
  duplicateKeyName,
  escapeLike,
  fromDbId,
  joinName,
  parseRole,
  parseStatus,
  splitDisplayName,
  toDbId,
  toDbIds,
  usernameFromEmail,
} from "./mapping";

interface StudentRow {
  student_id: number;
  public_id: string;
  first_name: string;
  last_name: string;
  email: string;
  major_id: number;
  year_of_study: number | null;
  role: string | null;
  status: string | null;
  email_verified_at: Date | null;
  registration_date: Date | null;
}

const COLUMNS =
  "student_id, public_id, first_name, last_name, email, major_id, year_of_study, role, status, " +
  "email_verified_at, registration_date";

/**
 * Accounts are rows of `students`. Sign-in is passwordless, so `password_hash` stays NULL
 * for accounts created by FENSpace. The password hash is never read.
 */
export class MysqlAccountRepository implements AccountRepository {
  constructor(private readonly db: Db) {}

  async findById(id: UserId): Promise<Account | null> {
    const studentId = toDbId(id);
    if (studentId === null) return null;
    const [row] = await this.db.select<StudentRow>(
      `SELECT ${COLUMNS} FROM students WHERE student_id = ?`,
      [studentId],
    );
    return row ? toAccount(row) : null;
  }

  async listByIds(ids: readonly UserId[]): Promise<Account[]> {
    const studentIds = toDbIds(ids);
    if (studentIds.length === 0) return [];
    const rows = await this.db.select<StudentRow>(
      `SELECT ${COLUMNS} FROM students WHERE student_id IN (?)`,
      [studentIds],
    );
    const byId = new Map(rows.map((row) => [fromDbId(row.student_id), toAccount(row)]));
    return [...new Set(ids)].flatMap((id) => {
      const account = byId.get(id);
      return account ? [account] : [];
    });
  }

  async findByEmail(email: string): Promise<Account | null> {
    const [row] = await this.db.select<StudentRow>(
      `SELECT ${COLUMNS} FROM students WHERE email = ? LIMIT 1`,
      [normalizeEmail(email)],
    );
    return row ? toAccount(row) : null;
  }

  async create(input: NewAccount): Promise<Account> {
    const email = normalizeEmail(input.email);
    const majorId = toDbId(input.programId);
    if (majorId === null) throw new Error(`Unknown program: ${input.programId}`);
    const { firstName, lastName } = splitDisplayName(input.displayName);
    const baseUsername = usernameFromEmail(email);

    // Email uniqueness is enforced by the table's unique key, so concurrent requests can't
    // create two accounts. Usernames only need to be unique; on a clash, add a suffix.
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const username =
        attempt === 0 ? baseUsername : `${baseUsername}.${randomBytes(3).toString("hex")}`;
      try {
        const result = await this.db.run(
          "INSERT INTO students (first_name, last_name, username, email, password_hash, major_id, " +
            "year_of_study, registration_date, email_verified_at, role, status) " +
            "VALUES (?, ?, ?, ?, NULL, ?, ?, ?, ?, 'student', 'active')",
          [
            firstName,
            lastName,
            username,
            email,
            majorId,
            input.yearOfStudy,
            input.createdAt,
            input.emailVerifiedAt,
          ],
        );
        const account = await this.findById(fromDbId(result.insertId));
        if (!account) throw new Error("The new student row could not be read back.");
        return account;
      } catch (error) {
        const key = duplicateKeyName(error);
        if (key === "email") throw new DuplicateEmailError();
        if (key !== "username") throw error;
      }
    }
    throw new Error("Could not find a free username for the new student.");
  }

  async findByPublicId(publicId: string): Promise<Account | null> {
    if (!/^[a-f0-9]{16}$/.test(publicId)) return null;
    const [row] = await this.db.select<StudentRow>(
      `SELECT ${COLUMNS} FROM students WHERE public_id = ? LIMIT 1`,
      [publicId],
    );
    return row ? toAccount(row) : null;
  }

  async search(query: string, limit: number): Promise<Account[]> {
    const words = query.trim().split(/\s+/).filter(Boolean).slice(0, 6);
    // The column collation (utf8mb4_0900_ai_ci) ignores case and accents.
    const conditions = words.map(
      () => "(CONCAT_WS(' ', first_name, last_name) LIKE ? OR email LIKE ?)",
    );
    const params = words.flatMap((word) => {
      const pattern = `%${escapeLike(word)}%`;
      return [pattern, pattern];
    });
    const rows = await this.db.select<StudentRow>(
      `SELECT ${COLUMNS} FROM students ${conditions.length ? `WHERE ${conditions.join(" AND ")}` : ""} ` +
        "ORDER BY first_name, last_name, student_id LIMIT ?",
      [...params, limit],
    );
    return rows.map(toAccount);
  }

  async updateProfile(
    id: UserId,
    profile: { programId: string; yearOfStudy: number | null },
  ): Promise<Account | null> {
    const majorId = toDbId(profile.programId);
    if (majorId === null) return null;
    return this.updateColumns(id, "major_id = ?, year_of_study = ?", [
      majorId,
      profile.yearOfStudy,
    ]);
  }

  async setRole(id: UserId, role: Role): Promise<Account | null> {
    return this.updateColumns(id, "role = ?", [role]);
  }

  async setStatus(id: UserId, status: AccountStatus): Promise<Account | null> {
    return this.updateColumns(id, "status = ?", [status]);
  }

  async setDisplayName(id: UserId, displayName: string): Promise<Account | null> {
    const { firstName, lastName } = splitDisplayName(displayName);
    return this.updateColumns(id, "first_name = ?, last_name = ?", [firstName, lastName]);
  }

  /** `assignments` is always a constant from this file, never user input. */
  private async updateColumns(
    id: UserId,
    assignments: string,
    values: unknown[],
  ): Promise<Account | null> {
    const studentId = toDbId(id);
    if (studentId === null) return null;
    await this.db.run(`UPDATE students SET ${assignments} WHERE student_id = ?`, [
      ...values,
      studentId,
    ]);
    return this.findById(id);
  }
}

function toAccount(row: StudentRow): Account {
  const createdAt = row.registration_date ?? new Date(0);
  return {
    id: fromDbId(row.student_id),
    publicId: row.public_id,
    email: normalizeEmail(row.email),
    displayName: joinName(row.first_name, row.last_name) || "Student",
    programId: fromDbId(row.major_id),
    yearOfStudy: row.year_of_study,
    role: parseRole(row.role),
    status: parseStatus(row.status),
    emailVerifiedAt: row.email_verified_at ?? createdAt,
    createdAt,
  };
}
