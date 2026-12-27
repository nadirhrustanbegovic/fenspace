// Users, roles and the audit log (D-41, D-51). Admins give or take the moderator role, suspend
// and reactivate accounts and correct display names. Nobody changes their own account or
// another admin's on the site: admin rights come only from the server command (grantRole).
// Every change needs a reason and is written to the audit log.

import {
  findAccountByEmail,
  findAccountById,
  findProgramName,
  listAccounts,
  setAccountRole,
  setAccountStatus,
  type Account,
} from "./accounts.ts";
import { recordAudit } from "./audit.ts";
import { findOffering, type Catalog } from "./catalog.ts";
import type { Db } from "./database.ts";
import { CONTENT_TYPE_LABELS, findTarget, toContentType } from "./moderation.ts";
import { ROLE_LABELS, toRole, type Role } from "./permissions.ts";
import { endSessionsOf } from "./sessions.ts";
import { foldText } from "./text.ts";
import { cleanText } from "./validation.ts";

export const ACCOUNT_SEARCH_MIN_LENGTH = 2;
export const ACCOUNT_SEARCH_LIMIT = 25;
export const AUDIT_PAGE_SIZE = 25;

/** An account as admins see it. Admins are the only ones who see email addresses. */
export type AccountAdminView = {
  /** The public profile ID, which admin pages use to name the account. */
  profileId: string;
  displayName: string;
  email: string;
  programName: string | null;
  role: Role;
  roleLabel: string;
  status: "active" | "suspended";
  isSelf: boolean;
  /** False for the admin themselves and for other admins (server command only). */
  canManage: boolean;
};

export type AccountSearch = {
  query: string;
  /** False when the query was too short to search. */
  searched: boolean;
  accounts: AccountAdminView[];
  /** More accounts matched than the list shows. */
  more: boolean;
};

export function toAccountAdminView(db: Db, viewer: Account, account: Account): AccountAdminView {
  const isSelf = account.id === viewer.id;
  return {
    profileId: account.publicId,
    displayName: account.displayName,
    email: account.email,
    programName: findProgramName(db, account.programId),
    role: account.role,
    roleLabel: ROLE_LABELS[account.role],
    status: account.status,
    isSelf: isSelf,
    canManage: !isSelf && account.role !== "admin",
  };
}

/** Accounts whose name or email contains every word of the query, accents ignored. */
export function searchAccounts(db: Db, viewer: Account, raw: unknown): AccountSearch {
  const query = cleanText(raw, false).slice(0, 100);
  if (query.length < ACCOUNT_SEARCH_MIN_LENGTH) {
    return { query: query, searched: false, accounts: [], more: false };
  }
  const words = foldText(query).split(" ");
  const matches = listAccounts(db).filter((account) => {
    const text = foldText(`${account.displayName} ${account.email}`);
    return words.filter((word) => text.indexOf(word) === -1).length === 0;
  });
  matches.sort((a, b) => a.displayName.localeCompare(b.displayName) || a.id - b.id);
  return {
    query: query,
    searched: true,
    accounts: matches
      .slice(0, ACCOUNT_SEARCH_LIMIT)
      .map((account) => toAccountAdminView(db, viewer, account)),
    more: matches.length > ACCOUNT_SEARCH_LIMIT,
  };
}

/** Roles an admin can give on the site. */
export function toAssignableRole(value: unknown): "student" | "moderator" | null {
  return value === "student" || value === "moderator" ? value : null;
}

/** Suspended students are signed out at once and can't sign in until reactivated. */
export function changeStatus(db: Db, account: Account, status: "active" | "suspended"): void {
  setAccountStatus(db, account.id, status);
  if (status === "suspended") {
    endSessionsOf(db, account.id);
  }
}

/**
 * The server command (npm run admin:grant): the only way to make an admin. Recorded in the
 * audit log without an actor. Throws when there is no account with that email.
 */
export function grantRole(
  db: Db,
  email: string,
  roleValue: string,
  reason: string,
  now: Date,
): { name: string; from: Role; to: Role; changed: boolean } {
  const role = toRole(roleValue);
  if (role !== roleValue) {
    throw new Error('The role must be "admin", "moderator" or "student".');
  }
  const account = findAccountByEmail(db, email.trim().toLowerCase());
  if (account === null) {
    throw new Error(`There is no account with the email ${email}.`);
  }
  if (account.role === role) {
    return { name: account.displayName, from: role, to: role, changed: false };
  }
  setAccountRole(db, account.id, role);
  recordAudit(
    db,
    {
      actorId: null,
      action: "account.role",
      targetType: "account",
      targetId: account.id,
      reason: reason,
      details: { from: account.role, to: role },
    },
    now,
  );
  return { name: account.displayName, from: account.role, to: role, changed: true };
}

// ---------- The audit log ----------

export const AUDIT_ACTION_LABELS: Record<string, string> = {
  "content.hide": "Hid a post",
  "content.restore": "Restored a post",
  "reports.dismiss": "Dismissed reports",
  "question.lock": "Locked a discussion",
  "question.unlock": "Unlocked a discussion",
  "question.promote": "Moved a question into the FAQ",
  "account.role": "Changed a role",
  "account.suspend": "Suspended an account",
  "account.reactivate": "Reactivated an account",
  "account.rename": "Corrected a display name",
  "semester.update": "Changed a semester",
  // Written by the Next.js app before the overhaul; still in copied databases.
  "period.update": "Changed a semester",
  "offering.create": "Added a course offering",
  "offering.update": "Changed a course offering",
  "overview.update": "Edited a course overview",
};

export type AuditEntryView = {
  id: number;
  action: string;
  actionLabel: string;
  actorName: string;
  /** For example "Account: Demo Student" or "Answer in CSX101: “How is it graded?”". */
  targetLabel: string;
  reason: string | null;
  details: string | null;
  createdAt: string;
};

export type AuditPage = {
  entries: AuditEntryView[];
  page: number;
  pageCount: number;
  total: number;
};

type AuditRow = {
  audit_id: number;
  actor_id: number | null;
  action: string;
  target_type: string;
  target_id: string;
  reason: string | null;
  details: string | null;
  created_at: string;
};

/** One page of the audit log, newest first. */
export function auditPage(db: Db, catalog: Catalog, requestedPage: number): AuditPage {
  const rows = db
    .prepare(
      "SELECT audit_id, actor_id, action, target_type, target_id, reason, details, created_at FROM audit_log",
    )
    .all() as AuditRow[];
  rows.sort((a, b) => b.audit_id - a.audit_id);
  const pageCount = Math.max(1, Math.ceil(rows.length / AUDIT_PAGE_SIZE));
  const page = Math.min(Math.max(1, Math.trunc(requestedPage) || 1), pageCount);
  const names: Record<number, string> = {};
  function nameOf(id: number): string {
    if (names[id] === undefined) {
      const account = findAccountById(db, id);
      names[id] = account === null ? "Former account" : account.displayName;
    }
    return names[id];
  }

  const entries = rows.slice((page - 1) * AUDIT_PAGE_SIZE, page * AUDIT_PAGE_SIZE).map((row) => ({
    id: row.audit_id,
    action: row.action,
    actionLabel: AUDIT_ACTION_LABELS[row.action] ?? row.action,
    actorName: row.actor_id === null ? "Server command" : nameOf(row.actor_id),
    targetLabel: targetLabel(db, catalog, row, nameOf),
    reason: row.reason,
    details: formatDetails(row, catalog),
    createdAt: row.created_at,
  }));
  return { entries: entries, page: page, pageCount: pageCount, total: rows.length };
}

function targetLabel(
  db: Db,
  catalog: Catalog,
  row: AuditRow,
  nameOf: (id: number) => string,
): string {
  const id = Number(row.target_id);
  if (row.target_type === "account") {
    return `Account: ${nameOf(id)}`;
  }
  const type = toContentType(row.target_type);
  if (type !== null) {
    const target = findTarget(db, catalog, type, id);
    return target === null
      ? `${CONTENT_TYPE_LABELS[type]} ${row.target_id}`
      : `${CONTENT_TYPE_LABELS[type]} in ${catalog.courseById[target.courseId].code}: “${target.title}”`;
  }
  if (row.target_type === "offering") {
    const offering = findOffering(catalog, id);
    return offering === null
      ? `Offering ${row.target_id}`
      : `${catalog.courseById[offering.courseId].code}, ${catalog.periodById[offering.periodId].label}`;
  }
  if (row.target_type === "semester" || row.target_type === "period") {
    const period = catalog.periodById[id];
    return period === undefined ? `Semester ${row.target_id}` : `Semester ${period.label}`;
  }
  return `${row.target_type} ${row.target_id}`;
}

/** "from: student, to: moderator", with professor numbers shown as names. */
function formatDetails(row: AuditRow, catalog: Catalog): string | null {
  if (row.details === null) {
    return null;
  }
  let details: Record<string, unknown>;
  try {
    details = JSON.parse(row.details) as Record<string, unknown>;
  } catch (error) {
    return null;
  }
  if (typeof details !== "object" || details === null) {
    return null;
  }
  const professorKeys = ["from", "to", "professorId"];
  const parts: string[] = [];
  for (const key in details) {
    let value = details[key];
    if (row.action.indexOf("offering.") === 0 && professorKeys.indexOf(key) !== -1) {
      const name = catalog.professorNames[Number(value)];
      value = value === null ? "no professor" : (name ?? value);
    }
    parts.push(`${key}: ${String(value)}`);
  }
  return parts.length > 0 ? parts.join(", ") : null;
}
