import "server-only";
import { randomUUID } from "node:crypto";
import { normalizeEmail } from "@/domain/email";
import type { Account, UserId } from "@/domain/identity";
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
}
