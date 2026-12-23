import "server-only";
import * as z from "zod";
import { periodStatus, type PeriodStatus } from "@/domain/catalog";
import {
  offeringCreateSchema,
  offeringUpdateSchema,
  overviewToForm,
  parseOverviewForm,
  periodUpdateSchema,
  type OverviewFormValues,
} from "@/domain/catalog-admin";
import type { Viewer } from "@/domain/identity";
import { can } from "@/domain/permissions";
import { err, ok, type Result } from "@/domain/result";
import type { Clock } from "@/server/clock";
import type { AuditLog, CatalogRepository } from "@/server/ports";

export interface PeriodAdminView {
  id: string;
  label: string;
  startsOn: string;
  endsOn: string;
  weekCount: number;
  status: PeriodStatus;
}

export interface OfferingAdminView {
  id: string;
  periodId: string;
  periodLabel: string;
  instructorId: string | null;
  instructorName: string | null;
  hasOverview: boolean;
}

export interface CourseAdminView {
  course: { id: string; code: string; title: string };
  offerings: OfferingAdminView[];
  /** Semesters this course has no offering in yet. */
  availablePeriods: { id: string; label: string }[];
  instructors: { id: string; name: string }[];
}

export interface OverviewEditView {
  course: { id: string; code: string; title: string };
  offeringId: string;
  periodLabel: string;
  values: OverviewFormValues;
  updatedAt: Date | null;
}

export type CatalogAdminFailure =
  | { kind: "validation"; fieldErrors: Record<string, string[] | undefined> }
  | { kind: "not_found" }
  | { kind: "forbidden" };

/**
 * Admin catalog tools (D-41): FENSpace's own catalog data only. Courses and professors
 * belong to the team database and are read-only here.
 */
export class CatalogAdminService {
  constructor(
    private readonly deps: { catalog: CatalogRepository; audit: AuditLog; clock: Clock },
  ) {}

  async listPeriods(viewer: Viewer): Promise<PeriodAdminView[] | null> {
    if (!can(viewer.role, "catalog:manage")) return null;
    const today = this.today();
    return (await this.deps.catalog.listPeriods()).map((period) => ({
      id: period.id,
      label: period.label,
      startsOn: period.startsOn,
      endsOn: period.endsOn,
      weekCount: period.weekCount,
      status: periodStatus(period, today),
    }));
  }

  /**
   * Changes a semester's dates and number of teaching weeks. Fewer weeks hide notes in the
   * dropped weeks (nothing is deleted); they come back if the weeks are added again.
   */
  async updatePeriod(
    viewer: Viewer,
    periodId: string,
    input: unknown,
  ): Promise<Result<null, CatalogAdminFailure>> {
    if (!can(viewer.role, "catalog:manage")) return err({ kind: "forbidden" });
    const parsed = periodUpdateSchema.safeParse(input);
    if (!parsed.success) return err(validation(parsed.error));
    const before = (await this.deps.catalog.listPeriods()).find((period) => period.id === periodId);
    if (!before) return err({ kind: "not_found" });
    await this.deps.catalog.updatePeriod(periodId, parsed.data);
    await this.record(viewer, "period.update", "period", periodId, {
      period: before.label,
      startsOn: parsed.data.startsOn,
      endsOn: parsed.data.endsOn,
      weeks: parsed.data.weekCount,
    });
    return ok(null);
  }

  async getCourse(viewer: Viewer, courseId: string): Promise<CourseAdminView | null> {
    if (!can(viewer.role, "catalog:manage")) return null;
    const course = await this.deps.catalog.getCourse(courseId);
    if (!course) return null;
    const [offerings, periods, instructors] = await Promise.all([
      this.deps.catalog.listOfferings(courseId),
      this.deps.catalog.listPeriods(),
      this.deps.catalog.listAllInstructors(),
    ]);
    const periodLabels = new Map(periods.map((period) => [period.id, period.label]));
    const instructorNames = new Map(instructors.map((item) => [item.id, item.displayName]));
    const overviews = await Promise.all(
      offerings.map((offering) => this.deps.catalog.getCourseOverview(offering.id)),
    );
    const used = new Set(offerings.map((offering) => offering.periodId));
    return {
      course: { id: course.id, code: course.code, title: course.title },
      offerings: offerings.map((offering, index) => {
        const instructorId = offering.instructorIds[0] ?? null;
        return {
          id: offering.id,
          periodId: offering.periodId,
          periodLabel: periodLabels.get(offering.periodId) ?? "Unknown semester",
          instructorId,
          instructorName: instructorId ? (instructorNames.get(instructorId) ?? null) : null,
          hasOverview: overviews[index] !== null,
        };
      }),
      availablePeriods: periods
        .filter((period) => !used.has(period.id))
        .map((period) => ({ id: period.id, label: period.label })),
      instructors: instructors.map((item) => ({ id: item.id, name: item.displayName })),
    };
  }

  async createOffering(
    viewer: Viewer,
    courseId: string,
    input: unknown,
  ): Promise<Result<{ offeringId: string }, CatalogAdminFailure>> {
    if (!can(viewer.role, "catalog:manage")) return err({ kind: "forbidden" });
    const parsed = offeringCreateSchema.safeParse(input);
    if (!parsed.success) return err(validation(parsed.error));
    const course = await this.deps.catalog.getCourse(courseId);
    if (!course) return err({ kind: "not_found" });
    const [periods, offerings] = await Promise.all([
      this.deps.catalog.listPeriods(),
      this.deps.catalog.listOfferings(courseId),
    ]);
    if (!periods.some((period) => period.id === parsed.data.periodId)) {
      return err({ kind: "validation", fieldErrors: { periodId: ["Choose a semester."] } });
    }
    if (offerings.some((offering) => offering.periodId === parsed.data.periodId)) {
      return err({
        kind: "validation",
        fieldErrors: { periodId: ["This course already has an offering in that semester."] },
      });
    }
    if (!(await this.instructorExists(parsed.data.instructorId))) {
      return err({ kind: "validation", fieldErrors: { instructorId: ["Choose a professor."] } });
    }
    const offering = await this.deps.catalog.createOffering({ courseId, ...parsed.data });
    await this.record(viewer, "offering.create", "offering", offering.id, {
      course: course.code,
      periodId: parsed.data.periodId,
      instructorId: parsed.data.instructorId,
    });
    return ok({ offeringId: offering.id });
  }

  async setOfferingInstructor(
    viewer: Viewer,
    offeringId: string,
    input: unknown,
  ): Promise<Result<{ courseId: string }, CatalogAdminFailure>> {
    if (!can(viewer.role, "catalog:manage")) return err({ kind: "forbidden" });
    const parsed = offeringUpdateSchema.safeParse(input);
    if (!parsed.success) return err(validation(parsed.error));
    const offering = await this.deps.catalog.getOffering(offeringId);
    if (!offering) return err({ kind: "not_found" });
    if (!(await this.instructorExists(parsed.data.instructorId))) {
      return err({ kind: "validation", fieldErrors: { instructorId: ["Choose a professor."] } });
    }
    await this.deps.catalog.setOfferingInstructor(offeringId, parsed.data.instructorId);
    await this.record(viewer, "offering.update", "offering", offeringId, {
      from: offering.instructorIds[0] ?? null,
      to: parsed.data.instructorId,
    });
    return ok({ courseId: offering.courseId });
  }

  async getOverview(viewer: Viewer, offeringId: string): Promise<OverviewEditView | null> {
    if (!can(viewer.role, "catalog:manage")) return null;
    const offering = await this.deps.catalog.getOffering(offeringId);
    const course = offering ? await this.deps.catalog.getCourse(offering.courseId) : null;
    if (!offering || !course) return null;
    const [overview, periods] = await Promise.all([
      this.deps.catalog.getCourseOverview(offeringId),
      this.deps.catalog.listPeriods(),
    ]);
    return {
      course: { id: course.id, code: course.code, title: course.title },
      offeringId,
      periodLabel: periods.find((period) => period.id === offering.periodId)?.label ?? "",
      values: overviewToForm(overview),
      updatedAt: overview?.updatedAt ?? null,
    };
  }

  async saveOverview(
    viewer: Viewer,
    offeringId: string,
    values: Record<string, string>,
  ): Promise<Result<{ courseId: string }, CatalogAdminFailure>> {
    if (!can(viewer.role, "catalog:manage")) return err({ kind: "forbidden" });
    const offering = await this.deps.catalog.getOffering(offeringId);
    if (!offering) return err({ kind: "not_found" });
    const parsed = parseOverviewForm(values);
    if (!parsed.ok) return err({ kind: "validation", fieldErrors: parsed.error });
    await this.deps.catalog.saveCourseOverview(offeringId, parsed.value, this.deps.clock());
    await this.record(viewer, "overview.update", "offering", offeringId, {
      sections: parsed.value.map((section) => section.kind).join(", ") || "none",
    });
    return ok({ courseId: offering.courseId });
  }

  private async instructorExists(id: string | null): Promise<boolean> {
    if (id === null) return true;
    return (await this.deps.catalog.listInstructors([id])).length > 0;
  }

  private async record(
    viewer: Viewer,
    action: "period.update" | "offering.create" | "offering.update" | "overview.update",
    targetType: string,
    targetId: string,
    details: Record<string, string | number | null>,
  ) {
    await this.deps.audit.record({
      actorId: viewer.id,
      action,
      targetType,
      targetId,
      reason: null,
      details,
      createdAt: this.deps.clock(),
    });
  }

  private today(): string {
    return this.deps.clock().toISOString().slice(0, 10);
  }
}

function validation(error: z.ZodError): CatalogAdminFailure {
  return { kind: "validation", fieldErrors: z.flattenError(error).fieldErrors };
}
