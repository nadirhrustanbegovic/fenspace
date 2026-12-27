// One-time sign-in links and sessions, stored in SQLite (auth_links and sessions).
// Only SHA-256 hashes of tokens are stored. Dates are ISO 8601 text in UTC, which also
// sort correctly as text, so "expires_at < ?" compares them in time order.

import type { Db } from "./database.ts";
import { generateToken, hashToken, isWellFormedToken } from "./tokens.ts";

export const LINK_TTL_MINUTES = 15;
const SESSION_TTL_DAYS = 30;

export type LinkPurpose = "sign-in" | "register";

export type PendingRegistration = {
  displayName: string;
  programId: number;
  yearOfStudy: number | null;
};

export type LinkRequest = {
  email: string;
  purpose: LinkPurpose;
  pending: PendingRegistration | null;
  /** Already checked with safeRedirectPath. */
  redirectTo: string | null;
};

type LinkRow = {
  link_id: number;
  email: string;
  purpose: string;
  display_name: string | null;
  major_id: number | null;
  year_of_study: number | null;
  redirect_to: string | null;
  expires_at: string;
  used_at: string | null;
};

/** Creates a link and returns its token. Older unused links for the same address stop working. */
export function issueLink(db: Db, request: LinkRequest, now: Date): string {
  const timestamp = now.toISOString();
  db.prepare("DELETE FROM auth_links WHERE expires_at < ?").run(timestamp);
  db.prepare("UPDATE auth_links SET used_at = ? WHERE email = ? AND used_at IS NULL").run(
    timestamp,
    request.email,
  );

  const token = generateToken();
  const expiresAt = new Date(now.getTime() + LINK_TTL_MINUTES * 60 * 1000);
  db.prepare(
    `INSERT INTO auth_links (token_hash, email, purpose, display_name, major_id, year_of_study,
      redirect_to, created_at, expires_at, used_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)`,
  ).run(
    hashToken(token),
    request.email,
    request.purpose,
    request.pending ? request.pending.displayName : null,
    request.pending ? request.pending.programId : null,
    request.pending ? request.pending.yearOfStudy : null,
    request.redirectTo,
    timestamp,
    expiresAt.toISOString(),
  );
  return token;
}

/** The link, if it exists, hasn't been used and hasn't expired. */
function findUsableLink(db: Db, token: string, now: Date): LinkRow | null {
  if (!isWellFormedToken(token)) {
    return null;
  }
  const row = db.prepare("SELECT * FROM auth_links WHERE token_hash = ?").get(hashToken(token)) as
    LinkRow | undefined;
  if (!row || row.used_at !== null || row.expires_at <= now.toISOString()) {
    return null;
  }
  return row;
}

/** Checks a link without using it up (for the confirmation page). */
export function isUsableLink(db: Db, token: string, now: Date): boolean {
  return findUsableLink(db, token, now) !== null;
}

export type LinkClaim = {
  email: string;
  purpose: LinkPurpose;
  pending: PendingRegistration | null;
  redirectTo: string | null;
};

/** Uses up the link, exactly once. Returns null if it is unknown, used or expired. */
export function redeemLink(db: Db, token: string, now: Date): LinkClaim | null {
  const row = findUsableLink(db, token, now);
  if (!row) {
    return null;
  }
  // "AND used_at IS NULL" makes sure only one request can use the link.
  const result = db
    .prepare("UPDATE auth_links SET used_at = ? WHERE link_id = ? AND used_at IS NULL")
    .run(now.toISOString(), row.link_id);
  if (result.changes !== 1) {
    return null;
  }

  const purpose: LinkPurpose = row.purpose === "register" ? "register" : "sign-in";
  let pending: PendingRegistration | null = null;
  if (purpose === "register" && row.display_name !== null && row.major_id !== null) {
    pending = {
      displayName: row.display_name,
      programId: row.major_id,
      yearOfStudy: row.year_of_study,
    };
  }
  return { email: row.email, purpose: purpose, pending: pending, redirectTo: row.redirect_to };
}

export function createSession(
  db: Db,
  studentId: number,
  now: Date,
): { token: string; expiresAt: Date } {
  db.prepare("DELETE FROM sessions WHERE expires_at < ?").run(now.toISOString());
  const token = generateToken();
  const expiresAt = new Date(now.getTime() + SESSION_TTL_DAYS * 24 * 60 * 60 * 1000);
  db.prepare(
    "INSERT INTO sessions (token_hash, student_id, created_at, expires_at) VALUES (?, ?, ?, ?)",
  ).run(hashToken(token), studentId, now.toISOString(), expiresAt.toISOString());
  return { token: token, expiresAt: expiresAt };
}

/** The student a session token belongs to, or null if it is unknown or has expired. */
export function findSessionStudentId(db: Db, token: string, now: Date): number | null {
  if (!isWellFormedToken(token)) {
    return null;
  }
  const row = db
    .prepare("SELECT session_id, student_id, expires_at FROM sessions WHERE token_hash = ?")
    .get(hashToken(token)) as
    { session_id: number; student_id: number; expires_at: string } | undefined;
  if (!row) {
    return null;
  }
  if (row.expires_at <= now.toISOString()) {
    db.prepare("DELETE FROM sessions WHERE session_id = ?").run(row.session_id);
    return null;
  }
  return row.student_id;
}

/** Ends every session of a student, for example when an admin suspends the account. */
export function endSessionsOf(db: Db, studentId: number): void {
  db.prepare("DELETE FROM sessions WHERE student_id = ?").run(studentId);
}

export function deleteSession(db: Db, token: string): void {
  if (isWellFormedToken(token)) {
    db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(hashToken(token));
  }
}
