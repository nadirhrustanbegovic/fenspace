// Emails FENSpace sends. No email service is chosen yet (open decision), so every message is
// stored in the dev_mailbox table and shown at /dev/mailbox instead of being sent.

import type { Db } from "./database.ts";
import { LINK_TTL_MINUTES } from "./sessions.ts";

export type Email = {
  to: string;
  subject: string;
  text: string;
  /** The link the message is about, shown as a button in the dev mailbox. */
  link: string | null;
};

export type MailboxMessage = {
  id: number;
  to: string;
  subject: string;
  text: string;
  link: string | null;
  sentAt: string;
};

const FOOTER = [
  "--",
  "FENSpace is an independent student project and not an official IUS service.",
  "If you didn't request this email, you can safely ignore it.",
].join("\n");

const EXPIRY = `The link works once and expires in ${LINK_TTL_MINUTES} minutes.`;

export function verifyRegistrationEmail(to: string, displayName: string, url: string): Email {
  return {
    to: to,
    subject: "Confirm your FENSpace account",
    text: [
      `Hi ${displayName},`,
      "",
      "Confirm your student email to finish creating your FENSpace account:",
      url,
      "",
      EXPIRY,
      "",
      FOOTER,
    ].join("\n"),
    link: url,
  };
}

export function signInEmail(to: string, url: string): Email {
  return {
    to: to,
    subject: "Your FENSpace sign-in link",
    text: ["Use this link to sign in to FENSpace:", url, "", EXPIRY, "", FOOTER].join("\n"),
    link: url,
  };
}

export function alreadyRegisteredEmail(to: string, url: string): Email {
  return {
    to: to,
    subject: "Sign in to FENSpace",
    text: [
      "Someone tried to create a FENSpace account with this address, but it already has one.",
      "If that was you, use this link to sign in:",
      url,
      "",
      EXPIRY,
      "",
      FOOTER,
    ].join("\n"),
    link: url,
  };
}

export function noAccountEmail(to: string, registerUrl: string): Email {
  return {
    to: to,
    subject: "FENSpace sign-in request",
    text: [
      "We received a request to sign in to FENSpace with this address, but there is no account for it yet.",
      "",
      "Create your account here:",
      registerUrl,
      "",
      FOOTER,
    ].join("\n"),
    link: registerUrl,
  };
}

export function sendEmail(db: Db, email: Email, now: Date): void {
  db.prepare(
    "INSERT INTO dev_mailbox (to_email, subject, body, link, sent_at) VALUES (?, ?, ?, ?, ?)",
  ).run(email.to, email.subject, email.text, email.link, now.toISOString());
}

/** Newest first. */
export function listMailbox(db: Db): MailboxMessage[] {
  const rows = db.prepare("SELECT * FROM dev_mailbox").all() as {
    message_id: number;
    to_email: string;
    subject: string;
    body: string;
    link: string | null;
    sent_at: string;
  }[];
  return rows
    .map((row) => ({
      id: row.message_id,
      to: row.to_email,
      subject: row.subject,
      text: row.body,
      link: row.link,
      sentAt: row.sent_at,
    }))
    .sort((a, b) => b.id - a.id);
}
