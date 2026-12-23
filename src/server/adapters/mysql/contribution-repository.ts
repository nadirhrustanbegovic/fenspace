import "server-only";
import type { ContributionTotals, TimeRange } from "@/domain/contributors";
import type { ContributionRepository } from "@/server/ports";
import type { Db } from "./db";
import { fromDbId } from "./mapping";

type Counter = Exclude<keyof ContributionTotals, "userId" | "lastContributionAt">;

/**
 * Each source yields (student_id, at) for one kind of contribution. `at` decides whether it
 * falls in the range; only visible content counts. Accepted answers have no separate
 * timestamp, so they are dated by the answer.
 */
const SOURCES: { counter: Counter; select: string; at: string }[] = [
  {
    counter: "notes",
    select: "SELECT student_id, upload_date AS at FROM notes WHERE visibility = 'visible'",
    at: "upload_date",
  },
  {
    counter: "questions",
    select: "SELECT student_id, created_at AS at FROM questions WHERE visibility = 'visible'",
    at: "created_at",
  },
  {
    counter: "answers",
    select: "SELECT student_id, created_at AS at FROM answers WHERE visibility = 'visible'",
    at: "created_at",
  },
  {
    counter: "replies",
    select: "SELECT student_id, created_at AS at FROM replies WHERE visibility = 'visible'",
    at: "created_at",
  },
  {
    counter: "upvotesReceived",
    select:
      "SELECT n.student_id, l.created_at AS at FROM note_likes l " +
      "JOIN notes n ON n.note_id = l.note_id WHERE n.visibility = 'visible'",
    at: "l.created_at",
  },
  {
    counter: "upvotesReceived",
    select:
      "SELECT q.student_id, l.created_at AS at FROM question_likes l " +
      "JOIN questions q ON q.question_id = l.question_id WHERE q.visibility = 'visible'",
    at: "l.created_at",
  },
  {
    counter: "upvotesReceived",
    select:
      "SELECT a.student_id, l.created_at AS at FROM answer_likes l " +
      "JOIN answers a ON a.answer_id = l.answer_id WHERE a.visibility = 'visible'",
    at: "l.created_at",
  },
  {
    counter: "upvotesReceived",
    select:
      "SELECT r.student_id, l.created_at AS at FROM reply_likes l " +
      "JOIN replies r ON r.reply_id = l.reply_id WHERE r.visibility = 'visible'",
    at: "l.created_at",
  },
  {
    counter: "acceptedAnswers",
    select:
      "SELECT a.student_id, a.created_at AS at FROM questions q " +
      "JOIN answers a ON a.answer_id = q.accepted_answer_id " +
      "WHERE q.visibility = 'visible' AND a.visibility = 'visible'",
    at: "a.created_at",
  },
];

interface TotalRow {
  student_id: number;
  source: number;
  total: number;
  last_at: Date | null;
}

export class MysqlContributionRepository implements ContributionRepository {
  constructor(private readonly db: Db) {}

  async listTotals(range?: TimeRange): Promise<ContributionTotals[]> {
    const params: unknown[] = [];
    const parts = SOURCES.map((source, index) => {
      // The source index is a constant from this file, never user input.
      let sql = source.select.replace(/^SELECT /, `SELECT ${index} AS source, `);
      if (range) {
        sql += ` AND ${source.at} >= ? AND ${source.at} < ?`;
        params.push(range.from, range.to);
      }
      return sql;
    });
    const rows = await this.db.select<TotalRow>(
      "SELECT student_id, source, COUNT(*) AS total, MAX(at) AS last_at " +
        `FROM (${parts.join(" UNION ALL ")}) AS events GROUP BY student_id, source`,
      params,
    );

    const totals = new Map<string, ContributionTotals>();
    for (const row of rows) {
      const source = SOURCES[Number(row.source)];
      if (!source) continue;
      const userId = fromDbId(row.student_id);
      const lastAt = row.last_at ?? new Date(0);
      const entry = totals.get(userId) ?? {
        userId,
        notes: 0,
        questions: 0,
        answers: 0,
        replies: 0,
        upvotesReceived: 0,
        acceptedAnswers: 0,
        lastContributionAt: lastAt,
      };
      entry[source.counter] += Number(row.total);
      if (lastAt > entry.lastContributionAt) entry.lastContributionAt = lastAt;
      totals.set(userId, entry);
    }
    return [...totals.values()];
  }
}
