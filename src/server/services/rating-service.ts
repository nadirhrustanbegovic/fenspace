import "server-only";
import * as z from "zod";
import { periodStatus, type PeriodStatus } from "@/domain/catalog";
import type { Viewer } from "@/domain/identity";
import { can } from "@/domain/permissions";
import {
  RATING_PRIVACY_THRESHOLD,
  ratingSchema,
  summarizeRatings,
  type RatingSummary,
} from "@/domain/ratings";
import { err, ok, type Result } from "@/domain/result";
import type { Clock } from "@/server/clock";
import type { CatalogRepository, RatingRepository } from "@/server/ports";

export interface DifficultyRow {
  offeringId: string;
  periodLabel: string;
  periodStatus: PeriodStatus;
  instructorId: string;
  instructorName: string;
  /** Aggregate for this course + instructor + semester; hidden below the threshold. */
  summary: RatingSummary;
  /** The viewer's own rating. Shown only to the viewer. */
  yourScore: number | null;
  /** The viewer may rate this combination (signed-in student, semester has started). */
  canRate: boolean;
}

export interface DifficultyView {
  /** Course-level aggregate across every semester and instructor. */
  overall: RatingSummary;
  /** Newest semester first. */
  rows: DifficultyRow[];
  threshold: number;
}

export type RatingFailure =
  | { kind: "validation"; fieldErrors: Record<string, string[] | undefined> }
  | { kind: "forbidden" }
  | { kind: "not_found" }
  | { kind: "not_started" };

/** Difficulty ratings: one editable score per student, semester and instructor. */
export class RatingService {
  constructor(
    private readonly deps: { catalog: CatalogRepository; ratings: RatingRepository; clock: Clock },
  ) {}

  async getDifficulty(viewer: Viewer, courseId: string): Promise<DifficultyView | null> {
    if (!(await this.deps.catalog.getCourse(courseId))) return null;
    const offerings = await this.deps.catalog.listOfferings(courseId);
    const offeringIds = offerings.map((offering) => offering.id);
    const [periods, instructors, aggregates, mine] = await Promise.all([
      this.deps.catalog.listPeriods(),
      this.deps.catalog.listInstructors([
        ...new Set(offerings.flatMap((offering) => offering.instructorIds)),
      ]),
      this.deps.ratings.aggregate(offeringIds),
      this.deps.ratings.listByRater(viewer.id, offeringIds),
    ]);
    const periodById = new Map(periods.map((period) => [period.id, period]));
    const instructorNames = new Map(instructors.map((item) => [item.id, item.displayName]));
    const today = this.today();
    const viewerCanRate = can(viewer.role, "rating:submit");

    const rows: DifficultyRow[] = offerings.flatMap((offering) => {
      const period = periodById.get(offering.periodId);
      if (!period) return [];
      const status = periodStatus(period, today);
      return offering.instructorIds.map((instructorId) => {
        const aggregate = aggregates.find(
          (item) => item.offeringId === offering.id && item.instructorId === instructorId,
        );
        return {
          offeringId: offering.id,
          periodLabel: period.label,
          periodStatus: status,
          instructorId,
          instructorName: instructorNames.get(instructorId) ?? "Instructor",
          summary: summarizeRatings(aggregate?.sum ?? 0, aggregate?.count ?? 0),
          yourScore:
            mine.find(
              (rating) => rating.offeringId === offering.id && rating.instructorId === instructorId,
            )?.score ?? null,
          canRate: viewerCanRate && status !== "upcoming",
        };
      });
    });

    const total = aggregates.reduce(
      (accumulator, item) => ({
        sum: accumulator.sum + item.sum,
        count: accumulator.count + item.count,
      }),
      { sum: 0, count: 0 },
    );
    return {
      overall: summarizeRatings(total.sum, total.count),
      rows,
      threshold: RATING_PRIVACY_THRESHOLD,
    };
  }

  /** Creates or replaces the viewer's rating for one instructor in one semester. */
  async rate(
    viewer: Viewer,
    offeringId: string,
    input: unknown,
  ): Promise<Result<{ score: number }, RatingFailure>> {
    if (!can(viewer.role, "rating:submit")) return err({ kind: "forbidden" });
    const parsed = ratingSchema.safeParse(input);
    if (!parsed.success) {
      return err({ kind: "validation", fieldErrors: z.flattenError(parsed.error).fieldErrors });
    }

    const offering = await this.deps.catalog.getOffering(offeringId);
    if (!offering) return err({ kind: "not_found" });
    if (!offering.instructorIds.includes(parsed.data.instructorId)) {
      return err({
        kind: "validation",
        fieldErrors: { instructorId: ["Choose an instructor from this semester."] },
      });
    }
    const period = (await this.deps.catalog.listPeriods()).find(
      (item) => item.id === offering.periodId,
    );
    if (!period || periodStatus(period, this.today()) === "upcoming") {
      return err({ kind: "not_started" });
    }

    await this.deps.ratings.upsert({
      offeringId: offering.id,
      instructorId: parsed.data.instructorId,
      raterId: viewer.id,
      score: parsed.data.score,
      at: this.deps.clock(),
    });
    return ok({ score: parsed.data.score });
  }

  private today(): string {
    return this.deps.clock().toISOString().slice(0, 10);
  }
}
