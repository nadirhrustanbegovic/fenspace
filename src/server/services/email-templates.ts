import type { OutgoingEmail } from "@/server/ports";

type EmailContent = Pick<OutgoingEmail, "subject" | "text">;

const FOOTER = [
  "--",
  "FENSpace is an independent student project and not an official IUS service.",
  "If you didn't request this email, you can safely ignore it.",
].join("\n");

function expiryLine(ttlMinutes: number) {
  return `The link works once and expires in ${ttlMinutes} minutes.`;
}

export function verifyRegistrationEmail(params: {
  displayName: string;
  url: string;
  ttlMinutes: number;
}): EmailContent {
  return {
    subject: "Confirm your FENSpace account",
    text: [
      `Hi ${params.displayName},`,
      "",
      "Confirm your student email to finish creating your FENSpace account:",
      params.url,
      "",
      expiryLine(params.ttlMinutes),
      "",
      FOOTER,
    ].join("\n"),
  };
}

export function signInEmail(params: { url: string; ttlMinutes: number }): EmailContent {
  return {
    subject: "Your FENSpace sign-in link",
    text: [
      "Use this link to sign in to FENSpace:",
      params.url,
      "",
      expiryLine(params.ttlMinutes),
      "",
      FOOTER,
    ].join("\n"),
  };
}

export function alreadyRegisteredEmail(params: { url: string; ttlMinutes: number }): EmailContent {
  return {
    subject: "Sign in to FENSpace",
    text: [
      "Someone tried to create a FENSpace account with this address, but it already has one.",
      "If that was you, use this link to sign in:",
      params.url,
      "",
      expiryLine(params.ttlMinutes),
      "",
      FOOTER,
    ].join("\n"),
  };
}

export function noAccountEmail(params: { registerUrl: string }): EmailContent {
  return {
    subject: "FENSpace sign-in request",
    text: [
      "We received a request to sign in to FENSpace with this address, but there is no account for it yet.",
      "",
      "Create your account here:",
      params.registerUrl,
      "",
      FOOTER,
    ].join("\n"),
  };
}
