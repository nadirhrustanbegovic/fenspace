import "server-only";
import { createHash, randomBytes } from "node:crypto";

/** 256-bit random token, URL-safe (43 characters). */
export function generateToken(): string {
  return randomBytes(32).toString("base64url");
}

/** Tokens are stored only as SHA-256 hashes, so a leaked store cannot be replayed. */
export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("base64url");
}

/** Cheap shape check before any lookup; rejects junk and oversized input early. */
export function isWellFormedToken(token: string): boolean {
  return /^[A-Za-z0-9_-]{32,128}$/.test(token);
}
