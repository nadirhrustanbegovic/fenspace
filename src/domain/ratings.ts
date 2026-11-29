import * as z from "zod";
import type { UserId } from "./identity";

/**
 * Difficulty ratings belong to a course offering (semester) and one of its instructors,
 * never to the instructor as a person. Only aggregates are ever shown to others.
 */
export interface DifficultyRating {
  offeringId: string;
  instructorId: string;
  raterId: UserId;
  /** 1 = very easy … 5 = very difficult. */
  score: number;
  createdAt: Date;
  updatedAt: Date;
}

export const DIFFICULTY_LABELS: Record<number, string> = {
  1: "Very easy",
  2: "Easy",
  3: "Moderate",
  4: "Difficult",
  5: "Very difficult",
};

/**
 * Averages based on fewer ratings than this are hidden, so individual ratings can't be
 * inferred. The value 5 is the brief's suggested default, pending team approval.
 */
export const RATING_PRIVACY_THRESHOLD = 5;

export type RatingSummary =
  { status: "available"; average: number; count: number } | { status: "insufficient" };

export function summarizeRatings(
  sum: number,
  count: number,
  threshold: number = RATING_PRIVACY_THRESHOLD,
): RatingSummary {
  if (count < threshold || count === 0) return { status: "insufficient" };
  return { status: "available", average: Math.round((sum / count) * 10) / 10, count };
}

export const ratingSchema = z.object({
  instructorId: z
    .string({ error: "Choose an instructor." })
    .trim()
    .min(1, { error: "Choose an instructor." })
    .max(120),
  score: z.coerce
    .number({ error: "Choose a difficulty from 1 to 5." })
    .int({ error: "Choose a difficulty from 1 to 5." })
    .min(1, { error: "Choose a difficulty from 1 to 5." })
    .max(5, { error: "Choose a difficulty from 1 to 5." }),
});
