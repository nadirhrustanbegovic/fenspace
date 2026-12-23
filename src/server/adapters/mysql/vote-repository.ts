import "server-only";
import type { UserId } from "@/domain/identity";
import type { VoteRepository, VoteTargetType } from "@/server/ports";
import type { Db } from "./db";
import { fromDbId, toDbId, toDbIds } from "./mapping";

/**
 * Upvotes live in note_likes (from the team database) and question_likes, answer_likes and
 * reply_likes (same layout). Each table has a unique key on (target, student_id), so
 * retries and concurrent requests can never count twice.
 */
const TABLES: Record<VoteTargetType, { table: string; column: string }> = {
  note: { table: "note_likes", column: "note_id" },
  question: { table: "question_likes", column: "question_id" },
  answer: { table: "answer_likes", column: "answer_id" },
  reply: { table: "reply_likes", column: "reply_id" },
};

export class MysqlVoteRepository implements VoteRepository {
  constructor(private readonly db: Db) {}

  async setVote(input: {
    targetType: VoteTargetType;
    targetId: string;
    voterId: UserId;
    on: boolean;
    at: Date;
  }): Promise<void> {
    const { table, column } = TABLES[input.targetType];
    const targetId = toDbId(input.targetId);
    const studentId = toDbId(input.voterId);
    if (targetId === null || studentId === null) return;
    if (input.on) {
      await this.db.run(
        `INSERT INTO ${table} (${column}, student_id, created_at) VALUES (?, ?, ?) ` +
          "ON DUPLICATE KEY UPDATE like_id = like_id",
        [targetId, studentId, input.at],
      );
    } else {
      await this.db.run(`DELETE FROM ${table} WHERE ${column} = ? AND student_id = ?`, [
        targetId,
        studentId,
      ]);
    }
  }

  async countVotes(
    targetType: VoteTargetType,
    targetIds: readonly string[],
  ): Promise<Map<string, number>> {
    const { table, column } = TABLES[targetType];
    const ids = toDbIds(targetIds);
    if (ids.length === 0) return new Map();
    const rows = await this.db.select<{ target_id: number; total: number }>(
      `SELECT ${column} AS target_id, COUNT(*) AS total FROM ${table} ` +
        `WHERE ${column} IN (?) GROUP BY ${column}`,
      [ids],
    );
    return new Map(rows.map((row) => [fromDbId(row.target_id), Number(row.total)]));
  }

  async listVotedTargets(
    targetType: VoteTargetType,
    voterId: UserId,
    targetIds: readonly string[],
  ): Promise<Set<string>> {
    const { table, column } = TABLES[targetType];
    const ids = toDbIds(targetIds);
    const studentId = toDbId(voterId);
    if (ids.length === 0 || studentId === null) return new Set();
    const rows = await this.db.select<{ target_id: number }>(
      `SELECT ${column} AS target_id FROM ${table} WHERE student_id = ? AND ${column} IN (?)`,
      [studentId, ids],
    );
    return new Set(rows.map((row) => fromDbId(row.target_id)));
  }
}
