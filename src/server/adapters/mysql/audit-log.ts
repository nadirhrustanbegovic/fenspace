import "server-only";
import {
  isAuditAction,
  type AuditAction,
  type AuditDetails,
  type AuditEntry,
} from "@/domain/moderation";
import type { AuditLog, NewAuditEntry } from "@/server/ports";
import type { Db } from "./db";
import { fromNullableDbId, toDbId } from "./mapping";

interface AuditRow {
  audit_id: number | string;
  actor_id: number | null;
  action: string;
  target_type: string;
  target_id: string;
  reason: string | null;
  details: unknown;
  created_at: Date;
}

const SELECT_AUDIT =
  "SELECT audit_id, actor_id, action, target_type, target_id, reason, details, created_at FROM audit_log";

/** `audit_log`. Insert-only: nothing in the site updates or deletes these rows. */
export class MysqlAuditLog implements AuditLog {
  constructor(private readonly db: Db) {}

  async record(entry: NewAuditEntry): Promise<void> {
    const actorId = entry.actorId === null ? null : toDbId(entry.actorId);
    await this.db.run(
      "INSERT INTO audit_log (actor_id, action, target_type, target_id, reason, details, created_at) " +
        "VALUES (?, ?, ?, ?, ?, ?, ?)",
      [
        actorId,
        entry.action,
        entry.targetType,
        entry.targetId,
        entry.reason,
        entry.details === null ? null : JSON.stringify(entry.details),
        entry.createdAt,
      ],
    );
  }

  async list(options: { limit: number; offset: number }): Promise<AuditEntry[]> {
    const rows = await this.db.select<AuditRow>(
      `${SELECT_AUDIT} ORDER BY created_at DESC, audit_id DESC LIMIT ? OFFSET ?`,
      [options.limit, options.offset],
    );
    return rows.flatMap(toEntry);
  }

  async count(): Promise<number> {
    const [row] = await this.db.select<{ total: number }>(
      "SELECT COUNT(*) AS total FROM audit_log",
    );
    return Number(row?.total ?? 0);
  }

  async latestFor(
    targetType: string,
    targetIds: readonly string[],
    action: AuditAction,
  ): Promise<Map<string, AuditEntry>> {
    if (targetIds.length === 0) return new Map();
    const rows = await this.db.select<AuditRow>(
      `${SELECT_AUDIT} WHERE target_type = ? AND action = ? AND target_id IN (?) ` +
        "ORDER BY created_at DESC, audit_id DESC",
      [targetType, action, [...new Set(targetIds)]],
    );
    const latest = new Map<string, AuditEntry>();
    for (const entry of rows.flatMap(toEntry)) {
      if (!latest.has(entry.targetId)) latest.set(entry.targetId, entry);
    }
    return latest;
  }
}

function toEntry(row: AuditRow): AuditEntry[] {
  if (!isAuditAction(row.action)) return [];
  const raw = typeof row.details === "string" ? safeJson(row.details) : row.details;
  return [
    {
      id: String(row.audit_id),
      actorId: fromNullableDbId(row.actor_id),
      action: row.action,
      targetType: row.target_type,
      targetId: row.target_id,
      reason: row.reason,
      details: isDetails(raw) ? raw : null,
      createdAt: row.created_at,
    },
  ];
}

function isDetails(value: unknown): value is AuditDetails {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}
