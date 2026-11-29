import "server-only";
import type { UserId } from "@/domain/identity";
import type { Clock } from "@/server/clock";
import { generateToken, hashToken } from "@/server/crypto";
import type {
  AuthGateway,
  IssuedMagicLink,
  MagicLinkClaim,
  MagicLinkPurpose,
  MagicLinkRequest,
  SessionHandle,
  SessionInfo,
} from "@/server/ports";
import { clone, type MagicLinkRecord, type MockStore } from "./store";

const MAGIC_LINK_TTL_MINUTES = 15;
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;

/**
 * DEVELOPMENT ONLY. Magic links and sessions kept in memory. The production identity
 * provider will be an established auth library; configuration refuses this gateway
 * when FENSPACE_ENV=production.
 */
export class MockAuthGateway implements AuthGateway {
  readonly kind = "mock" as const;
  readonly magicLinkTtlMinutes = MAGIC_LINK_TTL_MINUTES;

  constructor(
    private readonly store: MockStore,
    private readonly clock: Clock,
  ) {}

  async issueMagicLink(request: MagicLinkRequest): Promise<IssuedMagicLink> {
    const now = this.clock();
    this.pruneExpired(now);
    // Only the newest link for an address stays usable.
    for (const [key, record] of this.store.magicLinks) {
      if (record.email === request.email && !record.usedAt) this.store.magicLinks.delete(key);
    }

    const token = generateToken();
    const expiresAt = new Date(now.getTime() + MAGIC_LINK_TTL_MINUTES * 60 * 1000);
    this.store.magicLinks.set(hashToken(token), {
      email: request.email,
      purpose: request.purpose,
      pendingRegistration: request.pendingRegistration ? clone(request.pendingRegistration) : null,
      redirectTo: request.redirectTo ?? null,
      createdAt: now,
      expiresAt,
      usedAt: null,
    });
    return { token, expiresAt };
  }

  async inspectMagicLink(
    token: string,
  ): Promise<{ email: string; purpose: MagicLinkPurpose } | null> {
    const record = this.usableLink(token);
    return record ? { email: record.email, purpose: record.purpose } : null;
  }

  async redeemMagicLink(token: string): Promise<MagicLinkClaim | null> {
    const record = this.usableLink(token);
    if (!record) return null;
    // Synchronous check-and-mark: atomic in this store. A real implementation must use
    // a conditional update (e.g. "WHERE used_at IS NULL") to guarantee single use.
    record.usedAt = this.clock();
    return {
      email: record.email,
      purpose: record.purpose,
      pendingRegistration: record.pendingRegistration ? clone(record.pendingRegistration) : null,
      redirectTo: record.redirectTo,
    };
  }

  async createSession(userId: UserId): Promise<SessionHandle> {
    const now = this.clock();
    this.pruneExpired(now);
    const token = generateToken();
    const expiresAt = new Date(now.getTime() + SESSION_TTL_MS);
    this.store.sessions.set(hashToken(token), { userId, createdAt: now, expiresAt });
    return { token, expiresAt };
  }

  async resolveSession(token: string): Promise<SessionInfo | null> {
    const key = hashToken(token);
    const session = this.store.sessions.get(key);
    if (!session) return null;
    if (session.expiresAt <= this.clock()) {
      this.store.sessions.delete(key);
      return null;
    }
    return { userId: session.userId, expiresAt: session.expiresAt };
  }

  async revokeSession(token: string): Promise<void> {
    this.store.sessions.delete(hashToken(token));
  }

  private usableLink(token: string): MagicLinkRecord | null {
    const record = this.store.magicLinks.get(hashToken(token));
    if (!record || record.usedAt || record.expiresAt <= this.clock()) return null;
    return record;
  }

  private pruneExpired(now: Date) {
    for (const [key, record] of this.store.magicLinks) {
      if (record.expiresAt <= now) this.store.magicLinks.delete(key);
    }
    for (const [key, session] of this.store.sessions) {
      if (session.expiresAt <= now) this.store.sessions.delete(key);
    }
  }
}
