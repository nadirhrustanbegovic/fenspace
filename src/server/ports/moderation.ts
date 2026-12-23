import type { UserId } from "@/domain/identity";
import type { ContentType, Report, ReportReason } from "@/domain/moderation";

export interface NewReport {
  targetType: ContentType;
  targetId: string;
  reporterId: UserId;
  reason: ReportReason;
  details: string | null;
  createdAt: Date;
}

export interface HiddenContentRef {
  targetType: ContentType;
  targetId: string;
  hiddenAt: Date;
}

/**
 * Reports and the moderation queue. A student has at most one open report per item
 * (enforced by the store, e.g. a unique key), so retries can't pile up reports.
 */
export interface ReportRepository {
  /** Creates an open report, or returns null if the reporter already has one open on it. */
  create(input: NewReport): Promise<Report | null>;
  /** Which of these targets the reporter has an open report on. */
  listReportedTargets(
    reporterId: UserId,
    targetType: ContentType,
    targetIds: readonly string[],
  ): Promise<Set<string>>;
  /** Open reports, oldest first. */
  listOpen(limit: number): Promise<Report[]>;
  /** Resolved and dismissed reports, most recently closed first. */
  listClosed(limit: number): Promise<Report[]>;
  countOpen(): Promise<number>;
  /** Closes every open report on the target; returns how many were closed. */
  closeForTarget(
    targetType: ContentType,
    targetId: string,
    closing: { status: "resolved" | "dismissed"; byId: UserId; at: Date },
  ): Promise<number>;
  /** Content a moderator hid, most recent first. */
  listHiddenContent(limit: number): Promise<HiddenContentRef[]>;
}
