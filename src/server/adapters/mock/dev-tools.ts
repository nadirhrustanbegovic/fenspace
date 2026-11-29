import "server-only";
import type { Account } from "@/domain/identity";
import type { DevMailboxEntry, DevTools } from "@/server/ports";
import { DEMO_ACCOUNT_ID_PREFIX } from "./seed";
import { clone, type MockStore } from "./store";

export class MockDevTools implements DevTools {
  constructor(private readonly store: MockStore) {}

  async listMailbox(): Promise<DevMailboxEntry[]> {
    return this.store.mailbox.map(clone);
  }

  async listDemoAccounts(): Promise<Account[]> {
    return [...this.store.accounts.values()]
      .filter((account) => account.id.startsWith(DEMO_ACCOUNT_ID_PREFIX))
      .map(clone);
  }
}
