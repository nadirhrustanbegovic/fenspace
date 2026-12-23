import "server-only";
import { randomBytes, randomUUID } from "node:crypto";
import { normalizeEmail } from "@/domain/email";
import type { Account, AccountStatus, Role, UserId } from "@/domain/identity";
import { foldForSearch } from "@/domain/text";
import { DuplicateEmailError, type AccountRepository, type NewAccount } from "@/server/ports";
import { clone, type MockStore } from "./store";

export class MockAccountRepository implements AccountRepository {
  constructor(private readonly store: MockStore) {}

  async findById(id: UserId): Promise<Account | null> {
    const account = this.store.accounts.get(id);
    return account ? clone(account) : null;
  }

  async listByIds(ids: readonly UserId[]): Promise<Account[]> {
    return ids.flatMap((id) => {
      const account = this.store.accounts.get(id);
      return account ? [clone(account)] : [];
    });
  }

  async findByEmail(email: string): Promise<Account | null> {
    const normalized = normalizeEmail(email);
    for (const account of this.store.accounts.values()) {
      if (account.email === normalized) return clone(account);
    }
    return null;
  }

  async create(input: NewAccount): Promise<Account> {
    const email = normalizeEmail(input.email);
    // Check-and-insert happens synchronously, so it is atomic in this single-threaded
    // store. A real adapter must rely on a unique constraint instead.
    for (const existing of this.store.accounts.values()) {
      if (existing.email === email) throw new DuplicateEmailError();
    }
    const account: Account = {
      id: `usr_${randomUUID()}`,
      publicId: randomBytes(8).toString("hex"),
      email,
      displayName: input.displayName,
      programId: input.programId,
      yearOfStudy: input.yearOfStudy,
      role: "student",
      status: "active",
      emailVerifiedAt: input.emailVerifiedAt,
      createdAt: input.createdAt,
    };
    this.store.accounts.set(account.id, account);
    return clone(account);
  }

  async findByPublicId(publicId: string): Promise<Account | null> {
    for (const account of this.store.accounts.values()) {
      if (account.publicId === publicId) return clone(account);
    }
    return null;
  }

  async search(query: string, limit: number): Promise<Account[]> {
    const words = foldForSearch(query.trim()).split(/\s+/).filter(Boolean);
    return [...this.store.accounts.values()]
      .filter((account) => {
        const haystack = foldForSearch(`${account.displayName} ${account.email}`);
        return words.every((word) => haystack.includes(word));
      })
      .sort((a, b) => a.displayName.localeCompare(b.displayName, "en") || a.id.localeCompare(b.id))
      .slice(0, limit)
      .map(clone);
  }

  async updateProfile(
    id: UserId,
    profile: { programId: string; yearOfStudy: number | null },
  ): Promise<Account | null> {
    return this.patch(id, profile);
  }

  async setRole(id: UserId, role: Role): Promise<Account | null> {
    return this.patch(id, { role });
  }

  async setStatus(id: UserId, status: AccountStatus): Promise<Account | null> {
    return this.patch(id, { status });
  }

  async setDisplayName(id: UserId, displayName: string): Promise<Account | null> {
    return this.patch(id, { displayName });
  }

  private patch(id: UserId, changes: Partial<Account>): Account | null {
    const account = this.store.accounts.get(id);
    if (!account) return null;
    Object.assign(account, changes);
    return clone(account);
  }
}
