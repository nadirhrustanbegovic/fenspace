import type { AcademicPeriod } from "./catalog";
import type { UserId } from "./identity";

/**
 * Top Contributors (D-39). Points reward helpful work over volume: a shared note or an
 * answer counts for more than a question or a reply, and upvotes and accepted answers
 * show that other students found it useful.
 */
export const CONTRIBUTION_POINTS = {
  note: 5,
  answer: 3,
  question: 1,
  reply: 1,
  upvote: 1,
  acceptedAnswer: 5,
} as const;

/** Leaderboard length; the viewer's own rank is shown even below it. */
export const LEADERBOARD_SIZE = 50;

export const LEADERBOARD_PERIODS = ["semester", "all"] as const;
export type LeaderboardPeriod = (typeof LEADERBOARD_PERIODS)[number];

export function parseLeaderboardPeriod(value: string | undefined): LeaderboardPeriod {
  return value === "all" ? "all" : "semester";
}

/**
 * One student's visible contributions in a time range. Only visible content counts, and
 * upvotes count when they were cast inside the range.
 */
export interface ContributionTotals {
  userId: UserId;
  notes: number;
  questions: number;
  answers: number;
  replies: number;
  upvotesReceived: number;
  acceptedAnswers: number;
  /** Time of the latest counted contribution: earlier means the score was reached first. */
  lastContributionAt: Date;
}

export interface TimeRange {
  /** Inclusive. */
  from: Date;
  /** Exclusive. */
  to: Date;
}

export function contributionPoints(totals: ContributionTotals): number {
  return (
    totals.notes * CONTRIBUTION_POINTS.note +
    totals.answers * CONTRIBUTION_POINTS.answer +
    totals.questions * CONTRIBUTION_POINTS.question +
    totals.replies * CONTRIBUTION_POINTS.reply +
    totals.upvotesReceived * CONTRIBUTION_POINTS.upvote +
    totals.acceptedAnswers * CONTRIBUTION_POINTS.acceptedAnswer
  );
}

export interface RankedContribution extends ContributionTotals {
  /** 1-based and unique: ties are broken, so the order never changes between views. */
  rank: number;
  points: number;
}

/**
 * Ranks students with at least one point: most points first; on a tie, whoever reached the
 * score first (earlier latest contribution), then by name, then by ID.
 */
export function rankContributions(
  totals: readonly ContributionTotals[],
  nameOf: (userId: UserId) => string,
): RankedContribution[] {
  return totals
    .map((item) => ({ ...item, points: contributionPoints(item) }))
    .filter((item) => item.points > 0)
    .sort(
      (a, b) =>
        b.points - a.points ||
        a.lastContributionAt.getTime() - b.lastContributionAt.getTime() ||
        nameOf(a.userId).localeCompare(nameOf(b.userId), "en") ||
        (a.userId < b.userId ? -1 : a.userId > b.userId ? 1 : 0),
    )
    .map((item, index) => ({ ...item, rank: index + 1 }));
}

/**
 * "This semester": the period running today, otherwise the most recent one that has
 * started (between semesters), otherwise null. `today` is an ISO date.
 */
export function leaderboardPeriod(
  periods: readonly AcademicPeriod[],
  today: string,
): AcademicPeriod | null {
  const started = periods
    .filter((period) => period.startsOn <= today)
    .sort((a, b) => (a.startsOn < b.startsOn ? 1 : a.startsOn > b.startsOn ? -1 : 0));
  return started.find((period) => today <= period.endsOn) ?? started[0] ?? null;
}

/** The period's calendar dates as a UTC time range, end date included. */
export function periodRange(period: AcademicPeriod): TimeRange {
  const to = new Date(`${period.endsOn}T00:00:00.000Z`);
  to.setUTCDate(to.getUTCDate() + 1);
  return { from: new Date(`${period.startsOn}T00:00:00.000Z`), to };
}
