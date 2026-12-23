import "server-only";
import type { UserId } from "@/domain/identity";
import type { DifficultyRating } from "@/domain/ratings";
import type { RatingAggregate, RatingRepository } from "@/server/ports";
import type { Db } from "./db";
import { fromDbId, toDbId, toDbIds } from "./mapping";

interface RatingRow {
  offering_id: number;
  professor_id: number;
  student_id: number;
  score: number;
  created_at: Date;
  updated_at: Date;
}

/**
 * Difficulty ratings in `difficulty_ratings`, unique per (offering, professor, student).
 * Instructor IDs are professor IDs.
 */
export class MysqlRatingRepository implements RatingRepository {
  constructor(private readonly db: Db) {}

  async upsert(input: {
    offeringId: string;
    instructorId: string;
    raterId: UserId;
    score: number;
    at: Date;
  }): Promise<void> {
    const offeringId = toDbId(input.offeringId);
    const professorId = toDbId(input.instructorId);
    const studentId = toDbId(input.raterId);
    if (offeringId === null || professorId === null || studentId === null) {
      throw new Error("A rating needs a valid offering, instructor and student.");
    }
    // One statement, so concurrent submissions converge on a single row.
    await this.db.run(
      "INSERT INTO difficulty_ratings (offering_id, professor_id, student_id, score, created_at, " +
        "updated_at) VALUES (?, ?, ?, ?, ?, ?) AS new " +
        "ON DUPLICATE KEY UPDATE score = new.score, updated_at = new.updated_at",
      [offeringId, professorId, studentId, input.score, input.at, input.at],
    );
  }

  async aggregate(offeringIds: readonly string[]): Promise<RatingAggregate[]> {
    const ids = toDbIds(offeringIds);
    if (ids.length === 0) return [];
    const rows = await this.db.select<{
      offering_id: number;
      professor_id: number;
      total: string | number;
      count: number;
    }>(
      "SELECT offering_id, professor_id, SUM(score) AS total, COUNT(*) AS count " +
        "FROM difficulty_ratings WHERE offering_id IN (?) GROUP BY offering_id, professor_id",
      [ids],
    );
    return rows.map((row) => ({
      offeringId: fromDbId(row.offering_id),
      instructorId: fromDbId(row.professor_id),
      sum: Number(row.total),
      count: Number(row.count),
    }));
  }

  async listByRater(raterId: UserId, offeringIds: readonly string[]): Promise<DifficultyRating[]> {
    const studentId = toDbId(raterId);
    const ids = toDbIds(offeringIds);
    if (studentId === null || ids.length === 0) return [];
    const rows = await this.db.select<RatingRow>(
      "SELECT offering_id, professor_id, student_id, score, created_at, updated_at " +
        "FROM difficulty_ratings WHERE student_id = ? AND offering_id IN (?)",
      [studentId, ids],
    );
    return rows.map((row) => ({
      offeringId: fromDbId(row.offering_id),
      instructorId: fromDbId(row.professor_id),
      raterId: fromDbId(row.student_id),
      score: row.score,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }));
  }
}
