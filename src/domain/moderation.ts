import * as z from "zod";
import type { UserId } from "./identity";
import { hasControlCharacters } from "./text";

/** Everything students can report and moderators can hide. */
export const CONTENT_TYPES = ["note", "question", "answer", "reply"] as const;
export type ContentType = (typeof CONTENT_TYPES)[number];

export function isContentType(value: unknown): value is ContentType {
  return CONTENT_TYPES.includes(value as ContentType);
}

export const CONTENT_TYPE_LABELS: Record<ContentType, string> = {
  note: "Note",
  question: "Question",
  answer: "Answer",
  reply: "Reply",
};

export const REPORT_REASONS = [
  "inaccurate",
  "inappropriate",
  "copyright",
  "sensitive",
  "other",
] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

export const REPORT_REASON_LABELS: Record<ReportReason, string> = {
  inaccurate: "Inaccurate or misleading",
  inappropriate: "Disrespectful or inappropriate",
  copyright: "Copyrighted, or not allowed to be shared",
  sensitive: "Private or sensitive information",
  other: "Something else",
};

export type ReportStatus = "open" | "resolved" | "dismissed";

/**
 * A student's report about a note, question, answer or reply. The reporter is never shown
 * to the author or to other students.
 */
export interface Report {
  id: string;
  targetType: ContentType;
  targetId: string;
  reporterId: UserId;
  reason: ReportReason;
  details: string | null;
  status: ReportStatus;
  createdAt: Date;
  resolvedAt: Date | null;
  resolvedById: UserId | null;
}

export const REPORT_DETAILS_MAX_LENGTH = 500;
export const MODERATION_NOTE_MIN_LENGTH = 3;
export const MODERATION_NOTE_MAX_LENGTH = 500;

export const reportSchema = z.object({
  reason: z.enum(REPORT_REASONS, { error: "Choose a reason." }),
  details: z
    .string()
    .trim()
    .max(REPORT_DETAILS_MAX_LENGTH, {
      error: `Use at most ${REPORT_DETAILS_MAX_LENGTH} characters.`,
    })
    .refine((value) => !hasControlCharacters(value, true), {
      error: "The text contains characters that aren't allowed.",
    })
    .transform((value) => (value === "" ? null : value)),
});

/** Every moderator and admin action needs a short reason, kept in the audit log. */
export const moderationNoteSchema = z.object({
  note: z
    .string({ error: "Give a short reason." })
    .trim()
    .min(1, { error: "Give a short reason." })
    .min(MODERATION_NOTE_MIN_LENGTH, {
      error: `Use at least ${MODERATION_NOTE_MIN_LENGTH} characters.`,
    })
    .max(MODERATION_NOTE_MAX_LENGTH, {
      error: `Use at most ${MODERATION_NOTE_MAX_LENGTH} characters.`,
    })
    .refine((value) => !hasControlCharacters(value, true), {
      error: "The text contains characters that aren't allowed.",
    }),
});

export const AUDIT_ACTIONS = [
  "content.hide",
  "content.restore",
  "reports.dismiss",
  "question.lock",
  "question.unlock",
  "account.role",
  "account.suspend",
  "account.reactivate",
  "account.rename",
  "period.update",
  "offering.create",
  "offering.update",
  "overview.update",
] as const;
export type AuditAction = (typeof AUDIT_ACTIONS)[number];

export const AUDIT_ACTION_LABELS: Record<AuditAction, string> = {
  "content.hide": "Hid content",
  "content.restore": "Restored content",
  "reports.dismiss": "Dismissed reports",
  "question.lock": "Locked a discussion",
  "question.unlock": "Unlocked a discussion",
  "account.role": "Changed a role",
  "account.suspend": "Suspended an account",
  "account.reactivate": "Reactivated an account",
  "account.rename": "Corrected a display name",
  "period.update": "Changed a semester",
  "offering.create": "Added a course offering",
  "offering.update": "Changed a course offering",
  "overview.update": "Edited a course overview",
};

export type AuditDetails = Record<string, string | number | boolean | null>;

/**
 * One privileged action. Written by the services (and the admin command), never edited or
 * deleted from the site. `actorId` is null for actions taken with the server command.
 */
export interface AuditEntry {
  id: string;
  actorId: UserId | null;
  action: AuditAction;
  targetType: string;
  targetId: string;
  reason: string | null;
  details: AuditDetails | null;
  createdAt: Date;
}

export function isAuditAction(value: unknown): value is AuditAction {
  return AUDIT_ACTIONS.includes(value as AuditAction);
}
