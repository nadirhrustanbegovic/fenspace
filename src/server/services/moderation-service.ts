import "server-only";
import * as z from "zod";
import type { UserId, Viewer } from "@/domain/identity";
import {
  CONTENT_TYPE_LABELS,
  moderationNoteSchema,
  REPORT_REASON_LABELS,
  reportSchema,
  type ContentType,
  type Report,
  type ReportStatus,
} from "@/domain/moderation";
import type { ContentVisibility } from "@/domain/notes";
import { can } from "@/domain/permissions";
import { profileHref } from "@/domain/profiles";
import { err, ok, type Result } from "@/domain/result";
import { excerpt } from "@/domain/text";
import { questionPageHref } from "@/lib/hrefs";
import type { Clock } from "@/server/clock";
import type {
  AccountRepository,
  AuditLog,
  CatalogRepository,
  NoteRepository,
  QaRepository,
  ReportRepository,
} from "@/server/ports";
import type { RateLimiter } from "@/server/rate-limit";
import { ContentLocator } from "./content-locator";

/** How much of each list the moderation queue shows. */
export const QUEUE_LIMIT = 50;

/** What moderators see of a reported or hidden item. */
export interface ContentPreview {
  targetType: ContentType;
  targetId: string;
  typeLabel: string;
  /** Note or question title; for answers and replies, the question they belong to. */
  title: string;
  text: string | null;
  authorName: string;
  authorProfileHref: string | null;
  courseCode: string;
  /** Where the item appears; null while the item (or its question) isn't visible. */
  href: string | null;
  /** Notes: the file, which moderators can open even while the note is hidden. */
  fileUrl: string | null;
  visibility: ContentVisibility;
  /** Questions only. */
  locked: boolean;
}

export interface ReportView {
  id: string;
  reasonLabel: string;
  details: string | null;
  createdAt: Date;
}

export interface OpenQueueItem {
  key: string;
  preview: ContentPreview;
  reports: ReportView[];
}

export interface ClosedReportView {
  id: string;
  preview: ContentPreview | null;
  reasonLabel: string;
  details: string | null;
  status: Exclude<ReportStatus, "open">;
  resolvedAt: Date | null;
  resolvedByName: string | null;
}

export interface HiddenItemView {
  key: string;
  preview: ContentPreview;
  hiddenAt: Date;
  reason: string | null;
  hiddenByName: string | null;
}

export interface ModerationQueue {
  open: OpenQueueItem[];
  closed: ClosedReportView[];
  hidden: HiddenItemView[];
  openReportCount: number;
}

export type ModerationFailure =
  | { kind: "validation"; fieldErrors: Record<string, string[] | undefined> }
  | { kind: "not_found" }
  | { kind: "forbidden" }
  | { kind: "own_content" }
  | { kind: "rate_limited"; retryAfterSeconds: number };

interface Target {
  type: ContentType;
  id: string;
  authorId: UserId;
  visibility: ContentVisibility;
  courseId: string;
  title: string;
  text: string | null;
  /** Visible question the item belongs to (itself for questions), for links. */
  questionVisible: boolean;
  questionId: string | null;
  note: { courseId: string; offeringId: string; weekId: string } | null;
  locked: boolean;
}

export interface ModerationServiceDeps {
  reports: ReportRepository;
  audit: AuditLog;
  notes: NoteRepository;
  qa: QaRepository;
  accounts: AccountRepository;
  catalog: CatalogRepository;
  clock: Clock;
  reportLimiter: RateLimiter;
}

/**
 * Reports and moderation (D-41). Students report; moderators review the queue, hide or
 * restore content, dismiss reports and lock discussions. Nothing is hidden automatically,
 * and every moderator action is written to the audit log with its reason.
 */
export class ModerationService {
  constructor(private readonly deps: ModerationServiceDeps) {}

  // ---------------------------------------------------------------- students

  async report(
    viewer: Viewer,
    targetType: ContentType,
    targetId: string,
    input: unknown,
  ): Promise<Result<{ alreadyReported: boolean }, ModerationFailure>> {
    if (!can(viewer.role, "content:report")) return err({ kind: "forbidden" });
    const target = await this.loadTarget(targetType, targetId);
    if (!target || target.visibility !== "visible" || !target.questionVisible) {
      return err({ kind: "not_found" });
    }
    if (target.authorId === viewer.id) return err({ kind: "own_content" });
    const parsed = reportSchema.safeParse(input);
    if (!parsed.success) return err(validation(parsed.error));

    const decision = this.deps.reportLimiter.consume(`report:${viewer.id}`);
    if (!decision.allowed) {
      return err({
        kind: "rate_limited",
        retryAfterSeconds: Math.max(1, Math.ceil(decision.retryAfterMs / 1000)),
      });
    }
    const created = await this.deps.reports.create({
      targetType,
      targetId: target.id,
      reporterId: viewer.id,
      reason: parsed.data.reason,
      details: parsed.data.details,
      createdAt: this.deps.clock(),
    });
    return ok({ alreadyReported: created === null });
  }

  // ---------------------------------------------------------------- moderators

  /** Open reports for the account menu badge; null for students. */
  async countOpenReports(viewer: Viewer): Promise<number | null> {
    if (!can(viewer.role, "moderation:review")) return null;
    return this.deps.reports.countOpen();
  }

  async getQueue(viewer: Viewer): Promise<ModerationQueue | null> {
    if (!can(viewer.role, "moderation:review")) return null;
    const [openReports, closedReports, hiddenRefs, openReportCount] = await Promise.all([
      this.deps.reports.listOpen(QUEUE_LIMIT * 4),
      this.deps.reports.listClosed(QUEUE_LIMIT),
      this.deps.reports.listHiddenContent(QUEUE_LIMIT),
      this.deps.reports.countOpen(),
    ]);

    // Group open reports by item, oldest report first.
    const groups = new Map<string, Report[]>();
    for (const report of openReports) {
      const key = `${report.targetType}:${report.targetId}`;
      groups.set(key, [...(groups.get(key) ?? []), report]);
    }
    const hideEntries = await this.latestHides(hiddenRefs);
    const targets = await this.loadTargets([
      ...[...groups.values()].map((reports) => reports[0]!),
      ...closedReports,
      ...hiddenRefs,
    ]);
    const people = await this.names([
      ...[...targets.values()].map((target) => target.authorId),
      ...closedReports.flatMap((report) => (report.resolvedById ? [report.resolvedById] : [])),
      ...[...hideEntries.values()].flatMap((entry) => (entry.actorId ? [entry.actorId] : [])),
    ]);
    const locator = new ContentLocator(this.deps.catalog);
    const preview = async (type: ContentType, id: string) => {
      const target = targets.get(`${type}:${id}`);
      return target ? this.toPreview(target, people, locator) : null;
    };

    const open = (
      await Promise.all(
        [...groups].slice(0, QUEUE_LIMIT).map(async ([key, reports]) => {
          const first = reports[0]!;
          const view = await preview(first.targetType, first.targetId);
          return view
            ? {
                key,
                preview: view,
                reports: reports.map((report) => ({
                  id: report.id,
                  reasonLabel: REPORT_REASON_LABELS[report.reason],
                  details: report.details,
                  createdAt: report.createdAt,
                })),
              }
            : null;
        }),
      )
    ).flatMap((item) => (item ? [item] : []));

    const closed = await Promise.all(
      closedReports.map(async (report) => ({
        id: report.id,
        preview: await preview(report.targetType, report.targetId),
        reasonLabel: REPORT_REASON_LABELS[report.reason],
        details: report.details,
        status: report.status === "dismissed" ? ("dismissed" as const) : ("resolved" as const),
        resolvedAt: report.resolvedAt,
        resolvedByName: report.resolvedById
          ? (people.get(report.resolvedById)?.name ?? null)
          : null,
      })),
    );

    const hidden = (
      await Promise.all(
        hiddenRefs.map(async (ref) => {
          const key = `${ref.targetType}:${ref.targetId}`;
          const view = await preview(ref.targetType, ref.targetId);
          const entry = hideEntries.get(key);
          return view
            ? {
                key,
                preview: view,
                hiddenAt: entry?.createdAt ?? ref.hiddenAt,
                reason: entry?.reason ?? null,
                hiddenByName: entry?.actorId ? (people.get(entry.actorId)?.name ?? null) : null,
              }
            : null;
        }),
      )
    )
      .flatMap((item) => (item ? [item] : []))
      .sort((a, b) => b.hiddenAt.getTime() - a.hiddenAt.getTime());

    return { open, closed, hidden, openReportCount };
  }

  /** Hides visible content for everyone and resolves its open reports. */
  async hide(
    viewer: Viewer,
    targetType: ContentType,
    targetId: string,
    input: unknown,
  ): Promise<Result<{ questionId: string | null }, ModerationFailure>> {
    return this.act(viewer, targetType, targetId, input, async (target, note, now) => {
      if (target.visibility !== "visible") return err({ kind: "not_found" });
      await this.setVisibility(target, "hidden", now);
      const closed = await this.deps.reports.closeForTarget(target.type, target.id, {
        status: "resolved",
        byId: viewer.id,
        at: now,
      });
      await this.record(viewer, "content.hide", target, note, now, { reports: closed });
      return ok({ questionId: target.type === "question" ? null : target.questionId });
    });
  }

  async restore(
    viewer: Viewer,
    targetType: ContentType,
    targetId: string,
    input: unknown,
  ): Promise<Result<{ questionId: string | null }, ModerationFailure>> {
    return this.act(viewer, targetType, targetId, input, async (target, note, now) => {
      if (target.visibility !== "hidden") return err({ kind: "not_found" });
      await this.setVisibility(target, "visible", now);
      await this.record(viewer, "content.restore", target, note, now, null);
      return ok({ questionId: target.questionId });
    });
  }

  /** Closes the open reports on an item without changing the item. */
  async dismiss(
    viewer: Viewer,
    targetType: ContentType,
    targetId: string,
    input: unknown,
  ): Promise<Result<{ questionId: string | null }, ModerationFailure>> {
    return this.act(viewer, targetType, targetId, input, async (target, note, now) => {
      const closed = await this.deps.reports.closeForTarget(target.type, target.id, {
        status: "dismissed",
        byId: viewer.id,
        at: now,
      });
      if (closed === 0) return err({ kind: "not_found" });
      await this.record(viewer, "reports.dismiss", target, note, now, { reports: closed });
      return ok({ questionId: target.questionId });
    });
  }

  /** Locked discussions take no new answers or replies; reading and voting still work. */
  async setLocked(
    viewer: Viewer,
    questionId: string,
    locked: boolean,
    input: unknown,
  ): Promise<Result<{ questionId: string }, ModerationFailure>> {
    return this.act(viewer, "question", questionId, input, async (target, note, now) => {
      if (target.visibility !== "visible" || target.locked === locked) {
        return err({ kind: "not_found" });
      }
      await this.deps.qa.updateQuestion(target.id, {
        lockedAt: locked ? now : null,
        lockedById: locked ? viewer.id : null,
      });
      await this.record(
        viewer,
        locked ? "question.lock" : "question.unlock",
        target,
        note,
        now,
        null,
      );
      return ok({ questionId: target.id });
    });
  }

  // ---------------------------------------------------------------- helpers

  private async act<T>(
    viewer: Viewer,
    targetType: ContentType,
    targetId: string,
    input: unknown,
    run: (target: Target, note: string, now: Date) => Promise<Result<T, ModerationFailure>>,
  ): Promise<Result<T, ModerationFailure>> {
    if (!can(viewer.role, "moderation:act")) return err({ kind: "forbidden" });
    const parsed = moderationNoteSchema.safeParse(input);
    if (!parsed.success) return err(validation(parsed.error));
    const target = await this.loadTarget(targetType, targetId);
    if (!target) return err({ kind: "not_found" });
    return run(target, parsed.data.note, this.deps.clock());
  }

  private async record(
    viewer: Viewer,
    action:
      "content.hide" | "content.restore" | "reports.dismiss" | "question.lock" | "question.unlock",
    target: Target,
    reason: string,
    at: Date,
    details: Record<string, number> | null,
  ): Promise<void> {
    await this.deps.audit.record({
      actorId: viewer.id,
      action,
      targetType: target.type,
      targetId: target.id,
      reason,
      details,
      createdAt: at,
    });
  }

  private async setVisibility(target: Target, visibility: "visible" | "hidden", now: Date) {
    switch (target.type) {
      case "note":
        // The file is kept, so the note can be restored (D-18).
        await this.deps.notes.setVisibility(target.id, visibility, now);
        return;
      // Q&A keeps updatedAt, so restored content isn't marked "edited".
      case "question":
        await this.deps.qa.updateQuestion(target.id, { visibility });
        return;
      case "answer":
        await this.deps.qa.updateAnswer(target.id, { visibility });
        return;
      case "reply":
        await this.deps.qa.updateReply(target.id, { visibility });
        return;
    }
  }

  private async loadTarget(type: ContentType, id: string): Promise<Target | null> {
    switch (type) {
      case "note": {
        const note = await this.deps.notes.getById(id);
        if (!note) return null;
        return {
          type,
          id: note.id,
          authorId: note.authorId,
          visibility: note.visibility,
          courseId: note.courseId,
          title: note.title,
          text: note.description,
          questionVisible: true,
          questionId: null,
          note,
          locked: false,
        };
      }
      case "question": {
        const question = await this.deps.qa.getQuestion(id);
        if (!question) return null;
        return {
          type,
          id: question.id,
          authorId: question.authorId,
          visibility: question.visibility,
          courseId: question.courseId,
          title: question.title,
          text: question.body,
          questionVisible: question.visibility === "visible",
          questionId: question.id,
          note: null,
          locked: question.lockedAt !== null,
        };
      }
      case "answer": {
        const answer = await this.deps.qa.getAnswer(id);
        const question = answer ? await this.deps.qa.getQuestion(answer.questionId) : null;
        if (!answer || !question) return null;
        return {
          type,
          id: answer.id,
          authorId: answer.authorId,
          visibility: answer.visibility,
          courseId: question.courseId,
          title: question.title,
          text: answer.body,
          questionVisible: question.visibility === "visible",
          questionId: question.id,
          note: null,
          locked: false,
        };
      }
      case "reply": {
        const reply = await this.deps.qa.getReply(id);
        const answer = reply ? await this.deps.qa.getAnswer(reply.answerId) : null;
        const question = answer ? await this.deps.qa.getQuestion(answer.questionId) : null;
        if (!reply || !answer || !question) return null;
        return {
          type,
          id: reply.id,
          authorId: reply.authorId,
          visibility: reply.visibility,
          courseId: question.courseId,
          title: question.title,
          text: reply.body,
          questionVisible: question.visibility === "visible" && answer.visibility !== "hidden",
          questionId: question.id,
          note: null,
          locked: false,
        };
      }
    }
  }

  private async loadTargets(
    refs: { targetType: ContentType; targetId: string }[],
  ): Promise<Map<string, Target>> {
    const keys = [...new Set(refs.map((ref) => `${ref.targetType}:${ref.targetId}`))];
    const loaded = await Promise.all(
      keys.map(async (key) => {
        const [type, ...rest] = key.split(":");
        return [key, await this.loadTarget(type as ContentType, rest.join(":"))] as const;
      }),
    );
    return new Map(loaded.flatMap(([key, target]) => (target ? [[key, target] as const] : [])));
  }

  private async latestHides(refs: { targetType: ContentType; targetId: string }[]) {
    const byType = new Map<ContentType, string[]>();
    for (const ref of refs)
      byType.set(ref.targetType, [...(byType.get(ref.targetType) ?? []), ref.targetId]);
    const entries = new Map<string, Awaited<ReturnType<AuditLog["list"]>>[number]>();
    await Promise.all(
      [...byType].map(async ([type, ids]) => {
        for (const [id, entry] of await this.deps.audit.latestFor(type, ids, "content.hide")) {
          entries.set(`${type}:${id}`, entry);
        }
      }),
    );
    return entries;
  }

  private async names(ids: string[]) {
    const accounts = await this.deps.accounts.listByIds([...new Set(ids)]);
    return new Map(
      accounts.map((account) => [
        account.id,
        {
          name: account.displayName,
          profileId: account.status === "active" ? account.publicId : null,
        },
      ]),
    );
  }

  private async toPreview(
    target: Target,
    people: Map<string, { name: string; profileId: string | null }>,
    locator: ContentLocator,
  ): Promise<ContentPreview> {
    const author = people.get(target.authorId);
    const showable = target.visibility === "visible" && target.questionVisible;
    const href = !showable
      ? null
      : target.note
        ? await locator.noteHref(target.note)
        : target.questionId
          ? questionPageHref(target.questionId)
          : null;
    return {
      targetType: target.type,
      targetId: target.id,
      typeLabel: CONTENT_TYPE_LABELS[target.type],
      title: target.title,
      text: target.text ? excerpt(target.text, 400) : null,
      authorName: author?.name ?? "Former student",
      authorProfileHref: author?.profileId ? profileHref(author.profileId) : null,
      courseCode: await locator.courseCode(target.courseId),
      href,
      fileUrl:
        target.type === "note" && target.visibility !== "removed"
          ? `/api/notes/${encodeURIComponent(target.id)}/file`
          : null,
      visibility: target.visibility,
      locked: target.locked,
    };
  }
}

function validation(error: z.ZodError): ModerationFailure {
  return { kind: "validation", fieldErrors: z.flattenError(error).fieldErrors };
}
