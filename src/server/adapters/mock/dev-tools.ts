import "server-only";
import type { Account } from "@/domain/identity";
import type { DevMailboxEntry, DevTools } from "@/server/ports";
import { DEMO_ACCOUNT_ID_PREFIX } from "./seed";
import { clone, type MockStore } from "./store";

export class MockDevTools implements DevTools {
  /**
   * @param demoAccounts false when accounts come from a real database: the fictional seed
   *   accounts don't exist there, so offering them for sign-in would be wrong.
   */
  constructor(
    private readonly store: MockStore,
    private readonly demoAccounts = true,
  ) {}

  async listMailbox(): Promise<DevMailboxEntry[]> {
    return this.store.mailbox.map(clone);
  }

  async listDemoAccounts(): Promise<Account[]> {
    if (!this.demoAccounts) return [];
    return [...this.store.accounts.values()]
      .filter((account) => account.id.startsWith(DEMO_ACCOUNT_ID_PREFIX))
      .map(clone);
  }
}
