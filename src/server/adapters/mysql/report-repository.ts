import "server-only";
import type { UserId } from "@/domain/identity";
import {
  isContentType,
  REPORT_REASONS,
  type ContentType,
  type Report,
  type ReportReason,
} from "@/domain/moderation";
import type { HiddenContentRef, NewReport, ReportRepository } from "@/server/ports";
import type { Db } from "./db";
import { duplicateKeyName, fromDbId, fromNullableDbId, toDbId, toDbIds } from "./mapping";

interface ReportRow {
  report_id: number;
  target_type: string;
  target_id: number;
  reporter_id: number;
  reason: string;
  details: string | null;
  status: string;
  created_at: Date;
  resolved_at: Date | null;
  resolved_by: number | null;
}

const SELECT_REPORTS =
  "SELECT report_id, target_type, target_id, reporter_id, reason, details, status, created_at, " +
  "resolved_at, resolved_by FROM reports";

/** `reports`; the unique key `reports_one_open` allows one open report per student and item. */
export class MysqlReportRepository implements ReportRepository {
  constructor(private readonly db: Db) {}

  async create(input: NewReport): Promise<Report | null> {
    const targetId = toDbId(input.targetId);
    const reporterId = toDbId(input.reporterId);
    if (targetId === null || reporterId === null) throw new Error("Invalid report.");
    try {
      const result = await this.db.run(
        "INSERT INTO reports (target_type, target_id, reporter_id, reason, details, status, created_at) " +
          "VALUES (?, ?, ?, ?, ?, 'open', ?)",
        [input.targetType, targetId, reporterId, input.reason, input.details, input.createdAt],
      );
      const [row] = await this.db.select<ReportRow>(`${SELECT_REPORTS} WHERE report_id = ?`, [
        result.insertId,
      ]);
      if (!row) throw new Error("The new report could not be read back.");
      return toReport(row);
    } catch (error) {
      if (duplicateKeyName(error) === "reports_one_open") return null;
      throw error;
    }
  }

  async listReportedTargets(
    reporterId: UserId,
    targetType: ContentType,
    targetIds: readonly string[],
  ): Promise<Set<string>> {
    const reporter = toDbId(reporterId);
    const ids = toDbIds(targetIds);
    if (reporter === null || ids.length === 0) return new Set();
    const rows = await this.db.select<{ target_id: number }>(
      "SELECT target_id FROM reports WHERE reporter_id = ? AND target_type = ? AND status = 'open' " +
        "AND target_id IN (?)",
      [reporter, targetType, ids],
    );
    return new Set(rows.map((row) => fromDbId(row.target_id)));
  }

  async listOpen(limit: number): Promise<Report[]> {
    const rows = await this.db.select<ReportRow>(
      `${SELECT_REPORTS} WHERE status = 'open' ORDER BY created_at, report_id LIMIT ?`,
      [limit],
    );
    return rows.flatMap(toReportOrSkip);
  }

  async listClosed(limit: number): Promise<Report[]> {
    const rows = await this.db.select<ReportRow>(
      `${SELECT_REPORTS} WHERE status <> 'open' ORDER BY resolved_at DESC, report_id DESC LIMIT ?`,
      [limit],
    );
    return rows.flatMap(toReportOrSkip);
  }

  async countOpen(): Promise<number> {
    const [row] = await this.db.select<{ total: number }>(
      "SELECT COUNT(*) AS total FROM reports WHERE status = 'open'",
    );
    return Number(row?.total ?? 0);
  }

  async closeForTarget(
    targetType: ContentType,
    targetId: string,
    closing: { status: "resolved" | "dismissed"; byId: UserId; at: Date },
  ): Promise<number> {
    const id = toDbId(targetId);
    const byId = toDbId(closing.byId);
    if (id === null || byId === null) return 0;
    const result = await this.db.run(
      "UPDATE reports SET status = ?, resolved_by = ?, resolved_at = ? " +
        "WHERE target_type = ? AND target_id = ? AND status = 'open'",
      [closing.status, byId, closing.at, targetType, id],
    );
    return result.affectedRows;
  }

  async listHiddenContent(limit: number): Promise<HiddenContentRef[]> {
    const rows = await this.db.select<{ target_type: string; target_id: number; at: Date | null }>(
      "SELECT * FROM (" +
        "SELECT 'note' AS target_type, note_id AS target_id, COALESCE(updated_at, upload_date) AS at FROM notes WHERE visibility = 'hidden' " +
        "UNION ALL SELECT 'question', question_id, COALESCE(updated_at, created_at) FROM questions WHERE visibility = 'hidden' " +
        "UNION ALL SELECT 'answer', answer_id, COALESCE(updated_at, created_at) FROM answers WHERE visibility = 'hidden' " +
        "UNION ALL SELECT 'reply', reply_id, COALESCE(updated_at, created_at) FROM replies WHERE visibility = 'hidden'" +
        ") AS hidden ORDER BY at DESC, target_id DESC LIMIT ?",
      [limit],
    );
    return rows.flatMap((row) =>
      isContentType(row.target_type)
        ? [
            {
              targetType: row.target_type,
              targetId: fromDbId(row.target_id),
              hiddenAt: row.at ?? new Date(0),
            },
          ]
        : [],
    );
  }
}

function toReportOrSkip(row: ReportRow): Report[] {
  try {
    return [toReport(row)];
  } catch {
    return [];
  }
}

function toReport(row: ReportRow): Report {
  if (!isContentType(row.target_type)) throw new Error(`Unknown report target: ${row.target_type}`);
  const reason =
    REPORT_REASONS.find((item) => item === row.reason) ?? ("other" satisfies ReportReason);
  const status = row.status === "resolved" || row.status === "dismissed" ? row.status : "open";
  return {
    id: fromDbId(row.report_id),
    targetType: row.target_type,
    targetId: fromDbId(row.target_id),
    reporterId: fromDbId(row.reporter_id),
    reason,
    details: row.details,
    status,
    createdAt: row.created_at,
    resolvedAt: row.resolved_at,
    resolvedById: fromNullableDbId(row.resolved_by),
  };
}
