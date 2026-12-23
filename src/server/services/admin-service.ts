import "server-only";
import * as z from "zod";
import { displayNameSchema } from "@/domain/auth-schemas";
import { avatarAnimalFor, type AvatarAnimal } from "@/domain/avatars";
import {
  ROLE_LABELS,
  type Account,
  type AccountStatus,
  type Role,
  type UserId,
  type Viewer,
} from "@/domain/identity";
import {
  AUDIT_ACTION_LABELS,
  CONTENT_TYPE_LABELS,
  isContentType,
  moderationNoteSchema,
  type AuditAction,
  type AuditDetails,
} from "@/domain/moderation";
import { can } from "@/domain/permissions";
import { err, ok, type Result } from "@/domain/result";
import type { Clock } from "@/server/clock";
import type { AccountRepository, AuditLog, CatalogRepository } from "@/server/ports";

export const ACCOUNT_SEARCH_LIMIT = 25;
export const AUDIT_PAGE_SIZE = 25;

/** Roles an admin can give on the site. Admin rights come only from the server command. */
export const ASSIGNABLE_ROLES = ["student", "moderator"] as const satisfies readonly Role[];
export type AssignableRole = (typeof ASSIGNABLE_ROLES)[number];

/** An account as admins see it. Admins are the only ones who see emails. */
export interface AccountAdminView {
  id: UserId;
  displayName: string;
  email: string;
  programName: string | null;
  role: Role;
  roleLabel: string;
  status: AccountStatus;
  animal: AvatarAnimal;
  isSelf: boolean;
  /** False for the admin themselves and for other admins (server command only). */
  canManage: boolean;
}

export interface AuditEntryView {
  id: string;
  actionLabel: string;
  actorName: string;
  /** e.g. "Note note_123" or "Account Demo Student". */
  targetLabel: string;
  reason: string | null;
  details: string | null;
  createdAt: Date;
}

export interface AuditPage {
  entries: AuditEntryView[];
  page: number;
  pageCount: number;
  total: number;
}

export type AdminFailure =
  | { kind: "validation"; fieldErrors: Record<string, string[] | undefined> }
  | { kind: "not_found" }
  | { kind: "forbidden" };

export interface AdminServiceDeps {
  accounts: AccountRepository;
  audit: AuditLog;
  catalog: CatalogRepository;
  clock: Clock;
}

/**
 * Users, roles and the audit log (D-41). Nobody can change their own role or status, other
 * admins can't be changed on the site, and every change is recorded with its reason.
 */
export class AdminService {
  constructor(private readonly deps: AdminServiceDeps) {}

  async searchAccounts(viewer: Viewer, query: unknown): Promise<AccountAdminView[] | null> {
    if (!can(viewer.role, "roles:manage")) return null;
    const text = typeof query === "string" ? query.trim().slice(0, 100) : "";
    if (text.length < 2) return [];
    const [accounts, programs] = await Promise.all([
      this.deps.accounts.search(text, ACCOUNT_SEARCH_LIMIT),
      this.deps.catalog.listPrograms(),
    ]);
    const programNames = new Map(programs.map((program) => [program.id, program.name]));
    return accounts.map((account) => this.toView(viewer, account, programNames));
  }

  async setRole(
    viewer: Viewer,
    accountId: string,
    role: unknown,
    input: unknown,
  ): Promise<Result<null, AdminFailure>> {
    if (!ASSIGNABLE_ROLES.includes(role as AssignableRole)) {
      return err({ kind: "validation", fieldErrors: { role: ["Choose student or moderator."] } });
    }
    return this.manage(viewer, accountId, input, async (account, reason, now) => {
      if (account.role === role) return ok(null);
      await this.deps.accounts.setRole(account.id, role as AssignableRole);
      await this.record(viewer, "account.role", account, reason, now, {
        from: account.role,
        to: role as AssignableRole,
      });
      return ok(null);
    });
  }

  /** Suspended students are signed out at once and can't sign in again. */
  async setStatus(
    viewer: Viewer,
    accountId: string,
    status: unknown,
    input: unknown,
  ): Promise<Result<null, AdminFailure>> {
    if (status !== "active" && status !== "suspended") {
      return err({ kind: "validation", fieldErrors: { status: ["Choose a status."] } });
    }
    return this.manage(viewer, accountId, input, async (account, reason, now) => {
      if (account.status === status) return ok(null);
      await this.deps.accounts.setStatus(account.id, status);
      await this.record(
        viewer,
        status === "suspended" ? "account.suspend" : "account.reactivate",
        account,
        reason,
        now,
        null,
      );
      return ok(null);
    });
  }

  /** Corrects a display name (students can't change their own, to prevent impersonation). */
  async rename(
    viewer: Viewer,
    accountId: string,
    input: unknown,
  ): Promise<Result<null, AdminFailure>> {
    const parsed = z
      .object({ displayName: displayNameSchema })
      .safeParse(input && typeof input === "object" ? input : {});
    if (!parsed.success) {
      return err({ kind: "validation", fieldErrors: z.flattenError(parsed.error).fieldErrors });
    }
    return this.manage(viewer, accountId, input, async (account, reason, now) => {
      if (account.displayName === parsed.data.displayName) return ok(null);
      await this.deps.accounts.setDisplayName(account.id, parsed.data.displayName);
      await this.record(viewer, "account.rename", account, reason, now, {
        from: account.displayName,
        to: parsed.data.displayName,
      });
      return ok(null);
    });
  }

  async listAudit(viewer: Viewer, page: number): Promise<AuditPage | null> {
    if (!can(viewer.role, "audit:read")) return null;
    const total = await this.deps.audit.count();
    const pageCount = Math.max(1, Math.ceil(total / AUDIT_PAGE_SIZE));
    const current = Math.min(Math.max(1, Math.trunc(page) || 1), pageCount);
    const entries = await this.deps.audit.list({
      limit: AUDIT_PAGE_SIZE,
      offset: (current - 1) * AUDIT_PAGE_SIZE,
    });
    const accountIds = entries.flatMap((entry) => [
      ...(entry.actorId ? [entry.actorId] : []),
      ...(entry.targetType === "account" ? [entry.targetId] : []),
    ]);
    const names = new Map(
      (await this.deps.accounts.listByIds([...new Set(accountIds)])).map((account) => [
        account.id,
        account.displayName,
      ]),
    );
    return {
      page: current,
      pageCount,
      total,
      entries: entries.map((entry) => ({
        id: entry.id,
        actionLabel: AUDIT_ACTION_LABELS[entry.action],
        actorName: entry.actorId
          ? (names.get(entry.actorId) ?? "Former account")
          : "Server command",
        targetLabel: targetLabel(entry.targetType, entry.targetId, names),
        reason: entry.reason,
        details: formatDetails(entry.details),
        createdAt: entry.createdAt,
      })),
    };
  }

  private async manage(
    viewer: Viewer,
    accountId: string,
    input: unknown,
    run: (account: Account, reason: string, now: Date) => Promise<Result<null, AdminFailure>>,
  ): Promise<Result<null, AdminFailure>> {
    if (!can(viewer.role, "roles:manage")) return err({ kind: "forbidden" });
    const parsed = moderationNoteSchema.safeParse(input && typeof input === "object" ? input : {});
    if (!parsed.success) {
      return err({ kind: "validation", fieldErrors: z.flattenError(parsed.error).fieldErrors });
    }
    const account = await this.deps.accounts.findById(accountId);
    if (!account) return err({ kind: "not_found" });
    if (account.id === viewer.id || account.role === "admin") return err({ kind: "forbidden" });
    return run(account, parsed.data.note, this.deps.clock());
  }

  private async record(
    viewer: Viewer,
    action: AuditAction,
    account: Account,
    reason: string,
    at: Date,
    details: AuditDetails | null,
  ) {
    await this.deps.audit.record({
      actorId: viewer.id,
      action,
      targetType: "account",
      targetId: account.id,
      reason,
      details,
      createdAt: at,
    });
  }

  private toView(
    viewer: Viewer,
    account: Account,
    programNames: Map<string, string>,
  ): AccountAdminView {
    const isSelf = account.id === viewer.id;
    return {
      id: account.id,
      displayName: account.displayName,
      email: account.email,
      programName: programNames.get(account.programId) ?? null,
      role: account.role,
      roleLabel: ROLE_LABELS[account.role],
      status: account.status,
      animal: avatarAnimalFor(account.id),
      isSelf,
      canManage: !isSelf && account.role !== "admin",
    };
  }
}

function targetLabel(type: string, id: string, names: Map<string, string>): string {
  if (type === "account") return `Account: ${names.get(id) ?? "former account"}`;
  if (isContentType(type)) return `${CONTENT_TYPE_LABELS[type]} ${id}`;
  if (type === "period") return `Semester ${id}`;
  if (type === "offering") return `Offering ${id}`;
  return `${type} ${id}`;
}

function formatDetails(details: AuditDetails | null): string | null {
  if (!details) return null;
  const parts = Object.entries(details).map(([key, value]) => `${key}: ${String(value)}`);
  return parts.length ? parts.join(", ") : null;
}
