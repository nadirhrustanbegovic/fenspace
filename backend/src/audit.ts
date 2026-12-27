// The audit log: an append-only record of what moderators and admins did (brief §7). Rows are
// never changed or deleted. Phase 6 adds the page that lists them.

import type { Db } from "./database.ts";

export type AuditEntry = {
  /** Null for server commands. */
  actorId: number | null;
  /** For example "question.lock". */
  action: string;
  targetType: string;
  targetId: number | string;
  reason: string | null;
  details: Record<string, string | number | boolean | null> | null;
};

export function recordAudit(db: Db, entry: AuditEntry, now: Date): void {
  db.prepare(
    `INSERT INTO audit_log (actor_id, action, target_type, target_id, reason, details, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    entry.actorId,
    entry.action,
    entry.targetType,
    String(entry.targetId),
    entry.reason,
    entry.details === null ? null : JSON.stringify(entry.details),
    now.toISOString(),
  );
}
