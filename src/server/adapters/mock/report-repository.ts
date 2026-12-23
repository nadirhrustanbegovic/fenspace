import "server-only";
import { randomUUID } from "node:crypto";
import type { UserId } from "@/domain/identity";
import type { ContentType, Report } from "@/domain/moderation";
import type { HiddenContentRef, NewReport, ReportRepository } from "@/server/ports";
import { clone, type MockStore } from "./store";

export class MockReportRepository implements ReportRepository {
  constructor(private readonly store: MockStore) {}

  async create(input: NewReport): Promise<Report | null> {
    // Check-and-insert is synchronous, so atomic in this store; MySQL uses a unique key.
    for (const report of this.store.reports.values()) {
      if (
        report.status === "open" &&
        report.reporterId === input.reporterId &&
        report.targetType === input.targetType &&
        report.targetId === input.targetId
      ) {
        return null;
      }
    }
    const report: Report = {
      ...clone(input),
      id: `rep_${randomUUID()}`,
      status: "open",
      resolvedAt: null,
      resolvedById: null,
    };
    this.store.reports.set(report.id, report);
    return clone(report);
  }

  async listReportedTargets(
    reporterId: UserId,
    targetType: ContentType,
    targetIds: readonly string[],
  ): Promise<Set<string>> {
    const wanted = new Set(targetIds);
    const reported = new Set<string>();
    for (const report of this.store.reports.values()) {
      if (
        report.status === "open" &&
        report.reporterId === reporterId &&
        report.targetType === targetType &&
        wanted.has(report.targetId)
      ) {
        reported.add(report.targetId);
      }
    }
    return reported;
  }

  async listOpen(limit: number): Promise<Report[]> {
    return [...this.store.reports.values()]
      .filter((report) => report.status === "open")
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime() || a.id.localeCompare(b.id))
      .slice(0, limit)
      .map(clone);
  }

  async listClosed(limit: number): Promise<Report[]> {
    return [...this.store.reports.values()]
      .filter((report) => report.status !== "open")
      .sort(
        (a, b) =>
          (b.resolvedAt?.getTime() ?? 0) - (a.resolvedAt?.getTime() ?? 0) ||
          b.id.localeCompare(a.id),
      )
      .slice(0, limit)
      .map(clone);
  }

  async countOpen(): Promise<number> {
    return [...this.store.reports.values()].filter((report) => report.status === "open").length;
  }

  async closeForTarget(
    targetType: ContentType,
    targetId: string,
    closing: { status: "resolved" | "dismissed"; byId: UserId; at: Date },
  ): Promise<number> {
    let closed = 0;
    for (const report of this.store.reports.values()) {
      if (report.status !== "open" || report.targetType !== targetType) continue;
      if (report.targetId !== targetId) continue;
      report.status = closing.status;
      report.resolvedById = closing.byId;
      report.resolvedAt = closing.at;
      closed += 1;
    }
    return closed;
  }

  async listHiddenContent(limit: number): Promise<HiddenContentRef[]> {
    const items: HiddenContentRef[] = [];
    const collect = (
      targetType: ContentType,
      values: Iterable<{ id: string; visibility: string; updatedAt: Date }>,
    ) => {
      for (const item of values) {
        if (item.visibility === "hidden") {
          items.push({ targetType, targetId: item.id, hiddenAt: new Date(item.updatedAt) });
        }
      }
    };
    collect("note", this.store.notes.values());
    collect("question", this.store.questions.values());
    collect("answer", this.store.answers.values());
    collect("reply", this.store.replies.values());
    return items
      .sort(
        (a, b) =>
          b.hiddenAt.getTime() - a.hiddenAt.getTime() || b.targetId.localeCompare(a.targetId),
      )
      .slice(0, limit);
  }
}
