// Difficulty ratings (brief §6A, D-22). A rating belongs to one semester of a course and the
// instructor who taught it, never to the instructor as a person. Each student has at most one
// rating per semester and instructor, and can change it. Others only ever see averages, and
// only once enough students have rated, so no single rating can be worked out.

import { offeringsOf, periodStatus, type Catalog, type PeriodStatus } from "./catalog.ts";
import type { Account } from "./accounts.ts";
import type { Db } from "./database.ts";
import { can } from "./permissions.ts";

/** The brief's suggested default, pending the team's approval. */
export const RATING_PRIVACY_THRESHOLD = 5;

export const DIFFICULTY_LABELS: Record<number, string> = {
  1: "Very easy",
  2: "Easy",
  3: "Moderate",
  4: "Difficult",
  5: "Very difficult",
};

export type RatingSummary =
  { status: "available"; average: number; count: number } | { status: "insufficient" };

export type DifficultyRow = {
  offeringId: number;
  periodLabel: string;
  periodStatus: PeriodStatus;
  instructorName: string;
  summary: RatingSummary;
  /** The viewer's own rating, shown only to them. */
  yourScore: number | null;
  /** Signed-in students can rate semesters that have started. */
  canRate: boolean;
};

export type Difficulty = {
  /** Every semester and instructor of the course together. */
  overall: RatingSummary;
  /** Newest semester first; only semesters with a known instructor. */
  rows: DifficultyRow[];
  threshold: number;
};

/** The average to one decimal, or "insufficient" below the threshold. */
export function summarizeRatings(sum: number, count: number): RatingSummary {
  if (count === 0 || count < RATING_PRIVACY_THRESHOLD) {
    return { status: "insufficient" };
  }
  return { status: "available", average: Math.round((sum / count) * 10) / 10, count: count };
}

type RatingRow = { rating_id: number; student_id: number; score: number };

function ratingsOf(db: Db, offeringId: number, professorId: number): RatingRow[] {
  return db
    .prepare(
      "SELECT rating_id, student_id, score FROM difficulty_ratings WHERE offering_id = ? AND professor_id = ?",
    )
    .all(offeringId, professorId) as RatingRow[];
}

export function courseDifficulty(
  db: Db,
  catalog: Catalog,
  viewer: Account,
  courseId: number,
  today: string,
): Difficulty {
  const viewerCanRate = can(viewer.role, "rating:submit");
  let totalSum = 0;
  let totalCount = 0;
  const rows: DifficultyRow[] = [];

  offeringsOf(catalog, courseId).forEach((offering) => {
    if (offering.professorId === null) {
      return;
    }
    const period = catalog.periodById[offering.periodId];
    const status = periodStatus(period, today);
    const ratings = ratingsOf(db, offering.id, offering.professorId);
    let sum = 0;
    let yourScore: number | null = null;
    ratings.forEach((rating) => {
      sum += rating.score;
      if (rating.student_id === viewer.id) {
        yourScore = rating.score;
      }
    });
    totalSum += sum;
    totalCount += ratings.length;
    rows.push({
      offeringId: offering.id,
      periodLabel: period.label,
      periodStatus: status,
      instructorName: catalog.professorNames[offering.professorId] ?? "Instructor",
      summary: summarizeRatings(sum, ratings.length),
      yourScore: yourScore,
      canRate: viewerCanRate && status !== "upcoming",
    });
  });

  return {
    overall: summarizeRatings(totalSum, totalCount),
    rows: rows,
    threshold: RATING_PRIVACY_THRESHOLD,
  };
}

/** A score from the form: a whole number from 1 to 5, or null. */
export function toScore(value: unknown): number | null {
  const score = typeof value === "string" ? Number(value.trim()) : value;
  if (typeof score === "number" && Number.isInteger(score) && score >= 1 && score <= 5) {
    return score;
  }
  return null;
}

/** Saves the student's rating, replacing their earlier one for the same semester. */
export function saveRating(
  db: Db,
  input: { offeringId: number; professorId: number; studentId: number; score: number },
  now: Date,
): void {
  const at = now.toISOString();
  const existing = db
    .prepare(
      `SELECT rating_id FROM difficulty_ratings
      WHERE offering_id = ? AND professor_id = ? AND student_id = ?`,
    )
    .get(input.offeringId, input.professorId, input.studentId) as { rating_id: number } | undefined;
  if (existing !== undefined) {
    db.prepare("UPDATE difficulty_ratings SET score = ?, updated_at = ? WHERE rating_id = ?").run(
      input.score,
      at,
      existing.rating_id,
    );
    return;
  }
  db.prepare(
    `INSERT INTO difficulty_ratings (offering_id, professor_id, student_id, score, created_at,
      updated_at)
    VALUES (?, ?, ?, ?, ?, ?)`,
  ).run(input.offeringId, input.professorId, input.studentId, input.score, at, at);
}
