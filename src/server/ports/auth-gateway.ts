import type { UserId } from "@/domain/identity";

export type MagicLinkPurpose = "sign-in" | "register";

/** Profile details collected at registration, held in the link until the email is confirmed. */
export interface PendingRegistration {
  displayName: string;
  programId: string;
  yearOfStudy: number | null;
}

export interface MagicLinkRequest {
  email: string;
  purpose: MagicLinkPurpose;
  pendingRegistration?: PendingRegistration;
  /** Already-sanitized in-app path to open after sign-in. */
  redirectTo?: string | null;
}

export interface IssuedMagicLink {
  token: string;
  expiresAt: Date;
}

export interface MagicLinkClaim {
  email: string;
  purpose: MagicLinkPurpose;
  pendingRegistration: PendingRegistration | null;
  redirectTo: string | null;
}

export interface SessionHandle {
  token: string;
  expiresAt: Date;
}

export interface SessionInfo {
  userId: UserId;
  expiresAt: Date;
}

/**
 * Identity provider boundary: passwordless links and sessions. The mock keeps state in
 * memory; production will wrap an established auth library (chosen in the hardening
 * phase). Implementations store only token hashes and must make redemption atomic.
 */
export interface AuthGateway {
  readonly kind: "mock";
  /** How long a link stays valid, shown in emails. */
  readonly magicLinkTtlMinutes: number;
  /** Issues a single-use link token. Older unused links for the same email become invalid. */
  issueMagicLink(request: MagicLinkRequest): Promise<IssuedMagicLink>;
  /** Non-consuming check, used to render the confirmation page. */
  inspectMagicLink(token: string): Promise<{ email: string; purpose: MagicLinkPurpose } | null>;
  /** Consumes the token exactly once. Returns null if unknown, used or expired. */
  redeemMagicLink(token: string): Promise<MagicLinkClaim | null>;
  createSession(userId: UserId): Promise<SessionHandle>;
  resolveSession(token: string): Promise<SessionInfo | null>;
  revokeSession(token: string): Promise<void>;
}
