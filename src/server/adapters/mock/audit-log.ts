import "server-only";
import { randomUUID } from "node:crypto";
import type { AuditAction, AuditEntry } from "@/domain/moderation";
import type { AuditLog, NewAuditEntry } from "@/server/ports";
import { clone, type MockStore } from "./store";

export class MockAuditLog implements AuditLog {
  constructor(private readonly store: MockStore) {}

  async record(entry: NewAuditEntry): Promise<void> {
    this.store.audit.push({ ...clone(entry), id: `aud_${randomUUID()}` });
  }

  async list(options: { limit: number; offset: number }): Promise<AuditEntry[]> {
    return this.newestFirst()
      .slice(options.offset, options.offset + options.limit)
      .map(clone);
  }

  async count(): Promise<number> {
    return this.store.audit.length;
  }

  async latestFor(
    targetType: string,
    targetIds: readonly string[],
    action: AuditAction,
  ): Promise<Map<string, AuditEntry>> {
    const wanted = new Set(targetIds);
    const latest = new Map<string, AuditEntry>();
    for (const entry of this.newestFirst()) {
      if (entry.targetType !== targetType || entry.action !== action) continue;
      if (wanted.has(entry.targetId) && !latest.has(entry.targetId)) {
        latest.set(entry.targetId, clone(entry));
      }
    }
    return latest;
  }

  /** Entries are appended in time order; the index breaks ties between equal times. */
  private newestFirst(): AuditEntry[] {
    return this.store.audit
      .map((entry, index) => ({ entry, index }))
      .sort(
        (a, b) => b.entry.createdAt.getTime() - a.entry.createdAt.getTime() || b.index - a.index,
      )
      .map(({ entry }) => entry);
  }
}
