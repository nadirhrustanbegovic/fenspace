import type { AuditAction, AuditEntry } from "@/domain/moderation";

export type NewAuditEntry = Omit<AuditEntry, "id">;

/** Append-only record of privileged actions. Nothing here updates or deletes an entry. */
export interface AuditLog {
  record(entry: NewAuditEntry): Promise<void>;
  /** Newest first. */
  list(options: { limit: number; offset: number }): Promise<AuditEntry[]>;
  count(): Promise<number>;
  /** The newest entry with this action for each target, e.g. why a note was hidden. */
  latestFor(
    targetType: string,
    targetIds: readonly string[],
    action: AuditAction,
  ): Promise<Map<string, AuditEntry>>;
}
