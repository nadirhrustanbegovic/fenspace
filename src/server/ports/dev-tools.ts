import type { Account } from "@/domain/identity";

export interface DevMailboxEntry {
  id: string;
  to: string;
  subject: string;
  text: string;
  links: string[];
  sentAt: Date;
}

/** Development-only helpers. Only mock adapters provide these; production never does. */
export interface DevTools {
  /** Emails the mock mailer "sent", newest first. */
  listMailbox(): Promise<DevMailboxEntry[]>;
  /** Fictional seeded accounts available for one-click sign-in. */
  listDemoAccounts(): Promise<Account[]>;
}
