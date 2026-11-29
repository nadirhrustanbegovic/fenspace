export interface OutgoingEmail {
  to: string;
  subject: string;
  /** Plain-text body. Links are written out in full. */
  text: string;
}

export interface Mailer {
  readonly kind: "mock";
  send(email: OutgoingEmail): Promise<void>;
}
