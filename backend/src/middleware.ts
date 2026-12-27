// Middleware (BE 33-34): logging, accounts and permissions, unknown routes and errors.

import type { NextFunction, Request, Response } from "express";
import {
  findAccountById,
  findProgramName,
  toViewer,
  type Account,
  type Viewer,
} from "./accounts.ts";
import type { Config } from "./config.ts";
import { readCookie, SESSION_COOKIE } from "./cookies.ts";
import type { Db } from "./database.ts";
import { can, type Permission } from "./permissions.ts";
import { findSessionStudentId } from "./sessions.ts";

export function requestLogger(req: Request, res: Response, next: NextFunction): void {
  // req.path leaves out the query string, so nothing private ends up in the log.
  console.log(`${new Date().toISOString()} ${req.method} ${req.path}`);
  next();
}

/**
 * Refuses requests that change something (POST, PUT, PATCH, DELETE) when a browser says they
 * come from another site. Together with the SameSite cookie this stops cross-site request
 * forgery. Tools such as cURL send no Origin header and have no session cookie of a student.
 */
export function checkOrigin(config: Config) {
  return function (req: Request, res: Response, next: NextFunction): void {
    const changesData = req.method !== "GET" && req.method !== "HEAD";
    const origin = req.headers.origin;
    if (changesData && origin !== undefined && origin !== config.appUrl) {
      res.status(403).json({ error: "Requests from other sites are not allowed." });
      return;
    }
    next();
  };
}

/** The session cookie's student, if the session is valid and the account is active. */
export function accountForRequest(db: Db, req: Request): Account | null {
  const token = readCookie(req.headers.cookie, SESSION_COOKIE);
  if (token === null) {
    return null;
  }
  const studentId = findSessionStudentId(db, token, new Date());
  if (studentId === null) {
    return null;
  }
  const account = findAccountById(db, studentId);
  if (!account || account.status !== "active") {
    return null;
  }
  return account;
}

/**
 * Looks up the signed-in student once per request. Routes read it with viewerOf(res) (what
 * the student may see about themselves) or accountOf(res) (server side only: it holds the
 * account number).
 */
export function loadViewer(db: Db) {
  return function (req: Request, res: Response, next: NextFunction): void {
    const account = accountForRequest(db, req);
    res.locals.account = account;
    res.locals.viewer =
      account === null ? null : toViewer(account, findProgramName(db, account.programId));
    next();
  };
}

export function viewerOf(res: Response): Viewer | null {
  return (res.locals.viewer as Viewer | null | undefined) ?? null;
}

export function accountOf(res: Response): Account | null {
  return (res.locals.account as Account | null | undefined) ?? null;
}

/**
 * For routes behind requireViewer or requirePermission: the signed-in account. Throws if
 * that middleware is missing, so a route can never act without an account by mistake.
 */
export function signedInAccount(res: Response): Account {
  const account = accountOf(res);
  if (account === null) {
    throw new Error("signedInAccount() needs requireViewer or requirePermission first.");
  }
  return account;
}

/** Route middleware: only signed-in students get past it. */
export function requireViewer(req: Request, res: Response, next: NextFunction): void {
  if (viewerOf(res) === null) {
    res.status(401).json({ error: "Please log in to continue." });
    return;
  }
  next();
}

/** Route middleware: only students whose role has the permission get past it. */
export function requirePermission(permission: Permission) {
  return function (req: Request, res: Response, next: NextFunction): void {
    const viewer = viewerOf(res);
    if (viewer === null) {
      res.status(401).json({ error: "Please log in to continue." });
      return;
    }
    if (!can(viewer.role, permission)) {
      res.status(403).json({ error: "You don't have permission to do that." });
      return;
    }
    next();
  };
}

/** Catch-all for routes that don't exist. Registered after all routes. */
export function notFound(req: Request, res: Response): void {
  res.status(404).json({ error: "Not found." });
}

/**
 * Last middleware: turns any thrown error into a JSON 500 response. The details are only
 * logged on the server, never sent to the browser.
 */
export function errorHandler(err: unknown, req: Request, res: Response, next: NextFunction): void {
  // express.json() marks its own errors with a type: these are the client's mistake.
  if (typeof err === "object" && err !== null && "type" in err) {
    if (err.type === "entity.parse.failed") {
      res.status(400).json({ error: "The request body must be valid JSON." });
      return;
    }
    if (err.type === "entity.too.large") {
      res.status(413).json({ error: "The request is too large." });
      return;
    }
  }
  console.error(err);
  if (res.headersSent) {
    next(err);
    return;
  }
  res.status(500).json({ error: "Something went wrong. Please try again." });
}
