// Registration, passwordless sign-in and sign-out (mounted at /api/auth).
//
// - Only plain addresses on the student domain can register (checked here, on the server).
// - No account exists until the emailed link is opened, so nobody can claim another
//   student's address.
// - Answers never reveal whether an address already has an account.
// - A link is only used up by POST /verify, not by opening the page: email security
//   scanners that open links in advance can't use up the one-time link.

import express from "express";
import { createAccount, findAccountByEmail, findProgramName } from "../accounts.ts";
import type { Config } from "../config.ts";
import { clearedSessionCookie, readCookie, SESSION_COOKIE, sessionCookie } from "../cookies.ts";
import type { Db } from "../database.ts";
import {
  alreadyRegisteredEmail,
  noAccountEmail,
  sendEmail,
  signInEmail,
  verifyRegistrationEmail,
} from "../emails.ts";
import { viewerOf } from "../middleware.ts";
import { createRateLimiter } from "../rate-limit.ts";
import { createSession, deleteSession, isUsableLink, issueLink, redeemLink } from "../sessions.ts";
import {
  bodyOf,
  checkRegistration,
  checkStudentEmail,
  normalizeEmail,
  safeRedirectPath,
} from "../validation.ts";

/** At most 5 emails per address every 15 minutes. */
const LINK_REQUESTS_PER_WINDOW = 5;
const LINK_REQUEST_WINDOW_MS = 15 * 60 * 1000;

export function authRoutes(config: Config, db: Db): express.Router {
  const router = express.Router();
  const limiter = createRateLimiter(LINK_REQUESTS_PER_WINDOW, LINK_REQUEST_WINDOW_MS);
  const secureCookie = config.appUrl.startsWith("https://");

  function linkUrl(token: string): string {
    return `${config.appUrl}/verify/${token}`;
  }

  function tokenFrom(body: unknown): string {
    const token = bodyOf(body).token;
    return typeof token === "string" ? token : "";
  }

  function tooManyRequests(res: express.Response, retryAfterSeconds: number): void {
    const minutes = Math.ceil(retryAfterSeconds / 60);
    res.status(429).json({
      error: `Too many emails were requested for this address. Try again in ${minutes} ${minutes === 1 ? "minute" : "minutes"}.`,
      retryAfterSeconds: retryAfterSeconds,
    });
  }

  router.post("/register", (req, res) => {
    const checked = checkRegistration(bodyOf(req.body), config.allowedEmailDomains);
    const values = checked.values;
    if (values !== null && findProgramName(db, values.programId) === null) {
      checked.errors.programId = "Choose a program from the list.";
    }
    if (values === null || Object.keys(checked.errors).length > 0) {
      res.status(400).json({ error: "Please fix the highlighted fields.", fields: checked.errors });
      return;
    }

    const limit = limiter.consume(values.email);
    if (!limit.allowed) {
      tooManyRequests(res, limit.retryAfterSeconds);
      return;
    }

    const now = new Date();
    const existing = findAccountByEmail(db, values.email);
    if (existing) {
      // Already registered: send a sign-in link instead (suspended accounts get nothing).
      if (existing.status === "active") {
        const token = issueLink(
          db,
          { email: values.email, purpose: "sign-in", pending: null, redirectTo: null },
          now,
        );
        sendEmail(db, alreadyRegisteredEmail(values.email, linkUrl(token)), now);
      }
    } else {
      const token = issueLink(
        db,
        {
          email: values.email,
          purpose: "register",
          pending: {
            displayName: values.displayName,
            programId: values.programId,
            yearOfStudy: values.yearOfStudy,
          },
          redirectTo: null,
        },
        now,
      );
      sendEmail(db, verifyRegistrationEmail(values.email, values.displayName, linkUrl(token)), now);
    }
    res.json({ status: "sent" });
  });

  router.post("/login", (req, res) => {
    const input = bodyOf(req.body);
    const email = normalizeEmail(input.email);
    const emailError = checkStudentEmail(email, config.allowedEmailDomains);
    if (emailError) {
      res
        .status(400)
        .json({ error: "Please fix the highlighted fields.", fields: { email: emailError } });
      return;
    }

    const limit = limiter.consume(email);
    if (!limit.allowed) {
      tooManyRequests(res, limit.retryAfterSeconds);
      return;
    }

    const now = new Date();
    const account = findAccountByEmail(db, email);
    if (!account) {
      sendEmail(db, noAccountEmail(email, `${config.appUrl}/register`), now);
    } else if (account.status === "active") {
      const redirectTo = typeof input.next === "string" ? safeRedirectPath(input.next) : null;
      const token = issueLink(
        db,
        { email: email, purpose: "sign-in", pending: null, redirectTo: redirectTo },
        now,
      );
      sendEmail(db, signInEmail(email, linkUrl(token)), now);
    }
    res.json({ status: "sent" });
  });

  // Checks a link without using it up, so the page can show "Continue" or an error.
  router.post("/check-link", (req, res) => {
    res.json({ valid: isUsableLink(db, tokenFrom(req.body), new Date()) });
  });

  // Uses up the link, creates the account for a registration, and starts a session.
  router.post("/verify", (req, res) => {
    const now = new Date();
    const claim = redeemLink(db, tokenFrom(req.body), now);
    if (!claim) {
      res.status(400).json({
        error: "This link is invalid, has expired or was already used.",
        reason: "invalid_link",
      });
      return;
    }

    let account = findAccountByEmail(db, claim.email);
    if (
      !account &&
      claim.pending !== null &&
      findProgramName(db, claim.pending.programId) !== null
    ) {
      account = createAccount(
        db,
        {
          email: claim.email,
          displayName: claim.pending.displayName,
          programId: claim.pending.programId,
          yearOfStudy: claim.pending.yearOfStudy,
        },
        now,
      );
    }
    if (!account || account.status !== "active") {
      res.status(403).json({
        error:
          "This account can't sign in right now. Contact a FENSpace admin if you think this is a mistake.",
        reason: "account_unavailable",
      });
      return;
    }

    // Replaces any session this browser already had.
    const oldToken = readCookie(req.headers.cookie, SESSION_COOKIE);
    if (oldToken !== null) {
      deleteSession(db, oldToken);
    }
    const session = createSession(db, account.id, now);
    res.setHeader("Set-Cookie", sessionCookie(session.token, session.expiresAt, secureCookie));
    res.json({ redirectTo: safeRedirectPath(claim.redirectTo) });
  });

  router.post("/logout", (req, res) => {
    const token = readCookie(req.headers.cookie, SESSION_COOKIE);
    if (token !== null) {
      deleteSession(db, token);
    }
    res.setHeader("Set-Cookie", clearedSessionCookie(secureCookie));
    res.json({ status: "signed-out" });
  });

  // The signed-in student, or null. The email is only ever shown to its owner.
  router.get("/me", (req, res) => {
    res.json({ viewer: viewerOf(res) });
  });

  return router;
}
