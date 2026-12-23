import type { Account, AccountStatus, Role, UserId } from "@/domain/identity";

export interface NewAccount {
  email: string;
  displayName: string;
  programId: string;
  yearOfStudy: number | null;
  emailVerifiedAt: Date;
  createdAt: Date;
}

/**
 * App-level account records. Whether these live in the existing database, an
 * app-owned table or a companion store is decided during database discovery.
 */
export interface AccountRepository {
  findById(id: UserId): Promise<Account | null>;
  /** Unknown IDs are skipped. Used to show author display names. */
  listByIds(ids: readonly UserId[]): Promise<Account[]>;
  /** Looks up an account by its normalized email. */
  findByEmail(email: string): Promise<Account | null>;
  /**
   * Creates an active *student* account. Roles are never assigned through this path.
   * Must enforce email uniqueness and throw {@link DuplicateEmailError} on conflict.
   */
  create(input: NewAccount): Promise<Account>;
  findByPublicId(publicId: string): Promise<Account | null>;
  /** Admin search by name or email (case- and accent-insensitive), sorted by name. */
  search(query: string, limit: number): Promise<Account[]>;
  updateProfile(
    id: UserId,
    profile: { programId: string; yearOfStudy: number | null },
  ): Promise<Account | null>;
  setRole(id: UserId, role: Role): Promise<Account | null>;
  setStatus(id: UserId, status: AccountStatus): Promise<Account | null>;
  setDisplayName(id: UserId, displayName: string): Promise<Account | null>;
}

export class DuplicateEmailError extends Error {
  constructor() {
    super("An account with this email already exists.");
    this.name = "DuplicateEmailError";
  }
}
