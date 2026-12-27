// Development tools (mounted at /api/dev only when config.devTools is on).

import express from "express";
import type { Db } from "../database.ts";
import { listMailbox } from "../emails.ts";

export function devRoutes(db: Db): express.Router {
  const router = express.Router();

  // Emails are never really sent in development: they are kept here instead.
  router.get("/mailbox", (req, res) => {
    res.json({ messages: listMailbox(db) });
  });

  return router;
}
