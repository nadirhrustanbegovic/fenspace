// Routes anyone can call without an account.

import express from "express";
import { listProgramGroups } from "../accounts.ts";
import type { Config } from "../config.ts";
import type { Db } from "../database.ts";

export function publicRoutes(config: Config, db: Db): express.Router {
  const router = express.Router();

  // Lets the frontend (and cURL) check that the API and its database are running.
  router.get("/health", (req, res) => {
    const row = db.prepare("SELECT 1 AS ok").get() as { ok: number } | undefined;
    res.json({ status: "ok", database: row?.ok === 1 ? "ok" : "unavailable" });
  });

  // Settings the public pages show, such as which email addresses can register.
  router.get("/public-config", (req, res) => {
    res.json({ allowedEmailDomains: config.allowedEmailDomains, devTools: config.devTools });
  });

  // Study programs grouped by faculty, for the registration form.
  router.get("/programs", (req, res) => {
    res.json({ groups: listProgramGroups(db) });
  });

  return router;
}
