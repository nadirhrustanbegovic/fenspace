// Random tokens for sign-in links and sessions. They come from node:crypto, because
// Math.random() is guessable and must never protect an account (D-44).

import { createHash, randomBytes } from "node:crypto";

/** 256 random bits as URL-safe text (43 characters). */
export function generateToken(): string {
  return randomBytes(32).toString("base64url");
}

/** Tokens are stored only as SHA-256 hashes, so a copy of the database can't be used to sign in. */
export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("base64url");
}

/** Cheap shape check before any database lookup. */
export function isWellFormedToken(token: string): boolean {
  return /^[A-Za-z0-9_-]{32,128}$/.test(token);
}

/** The random 16-character ID used in profile links: never the account number. */
export function generatePublicId(): string {
  return randomBytes(8).toString("hex");
}
