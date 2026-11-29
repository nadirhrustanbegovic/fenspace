import "server-only";
import { randomUUID } from "node:crypto";
import type { Clock } from "@/server/clock";
import type { Mailer, OutgoingEmail } from "@/server/ports";
import type { MockStore } from "./store";

const MAILBOX_LIMIT = 50;

function extractLinks(text: string): string[] {
  return [...text.matchAll(/https?:\/\/[^\s<>"]+/g)].map((match) => match[0]);
}

/** DEVELOPMENT ONLY. Stores emails in the dev mailbox (/dev/mailbox) instead of sending them. */
export class MockMailer implements Mailer {
  readonly kind = "mock" as const;

  constructor(
    private readonly store: MockStore,
    private readonly clock: Clock,
  ) {}

  async send(email: OutgoingEmail): Promise<void> {
    this.store.mailbox.unshift({
      id: `mail_${randomUUID()}`,
      to: email.to,
      subject: email.subject,
      text: email.text,
      links: extractLinks(email.text),
      sentAt: this.clock(),
    });
    this.store.mailbox.length = Math.min(this.store.mailbox.length, MAILBOX_LIMIT);
    if (process.env.NODE_ENV !== "test") {
      console.info(`[mock-mailer] "${email.subject}" stored in the dev mailbox (/dev/mailbox).`);
    }
  }
}
