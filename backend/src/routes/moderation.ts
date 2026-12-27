// Reports and moderation (mounted at /api, D-41 and D-51).
//
// POST /reports                              { targetType, targetId, reason, details } students
// GET  /moderation                           the queue: open reports, hidden posts, closed reports
// POST /moderation/:targetType/:targetId/hide     { reason } hide a post, closing its reports
// POST /moderation/:targetType/:targetId/restore  { reason } show a hidden post again
// POST /moderation/:targetType/:targetId/dismiss  { reason } close the reports, keep the post
//
// targetType is note, question, answer or reply. Every moderator action needs a reason and is
// written to the audit log. Moderators never see who reported a post.

import express from "express";
import { recordAudit } from "../audit.ts";
import { loadCatalog } from "../catalog.ts";
import type { Clock } from "../clock.ts";
import type { Db } from "../database.ts";
import { requirePermission, signedInAccount } from "../middleware.ts";
import {
  checkActionReason,
  checkReport,
  closeReports,
  createReport,
  findTarget,
  isShown,
  moderationQueue,
  REPORTS_PER_HOUR,
  setVisibility,
  targetFromParams,
  toContentType,
  type ModerationTarget,
} from "../moderation.ts";
import { createRateLimiter, tooOftenMessage } from "../rate-limit.ts";
import { bodyOf, toId } from "../validation.ts";

const FIX_FIELDS = "Please fix the highlighted fields.";
const HOUR_MS = 60 * 60 * 1000;
const GONE = "This post isn't available any more.";

export function moderationRoutes(db: Db, clock: Clock): express.Router {
  const router = express.Router();
  const reportLimiter = createRateLimiter(REPORTS_PER_HOUR, HOUR_MS);

  router.post("/reports", requirePermission("content:report"), (req, res) => {
    const account = signedInAccount(res);
    const body = bodyOf(req.body);
    const type = toContentType(body.targetType);
    const id = toId(body.targetId);
    if (type === null || id === null) {
      res
        .status(400)
        .json({ error: "Say which note, question, answer or reply you're reporting." });
      return;
    }
    const target = findTarget(db, loadCatalog(db), type, id);
    if (target === null || !isShown(target)) {
      res.status(404).json({ error: GONE });
      return;
    }
    if (target.authorId === account.id) {
      res.status(400).json({ error: "You can't report your own post." });
      return;
    }
    const checked = checkReport(body);
    if (checked.reason === null || Object.keys(checked.errors).length > 0) {
      res.status(400).json({ error: FIX_FIELDS, fields: checked.errors });
      return;
    }
    const limit = reportLimiter.consume(`report:${account.id}`);
    if (!limit.allowed) {
      res.status(429).json({
        error: tooOftenMessage(limit.retryAfterSeconds, "reported"),
        retryAfterSeconds: limit.retryAfterSeconds,
      });
      return;
    }
    const created = createReport(
      db,
      account.id,
      target.type,
      target.id,
      checked.reason,
      checked.details,
      clock(),
    );
    res.status(created ? 201 : 200).json({ status: created ? "reported" : "already_reported" });
  });

  router.get("/moderation", requirePermission("moderation:review"), (req, res) => {
    res.json(moderationQueue(db, loadCatalog(db)));
  });

  /** The post named in the URL, and the moderator's reason; null after an error response. */
  function actionFor(
    req: express.Request,
    res: express.Response,
  ): { target: ModerationTarget; reason: string } | null {
    const ref = targetFromParams(req.params);
    const target = ref === null ? null : findTarget(db, loadCatalog(db), ref.type, ref.id);
    if (target === null) {
      res.status(404).json({ error: "This post doesn't exist." });
      return null;
    }
    const checked = checkActionReason(bodyOf(req.body));
    if (Object.keys(checked.errors).length > 0) {
      res.status(400).json({ error: FIX_FIELDS, fields: checked.errors });
      return null;
    }
    return { target: target, reason: checked.reason };
  }

  function record(
    moderatorId: number,
    action: string,
    target: ModerationTarget,
    reason: string,
    details: Record<string, number> | null,
    now: Date,
  ) {
    recordAudit(
      db,
      {
        actorId: moderatorId,
        action: action,
        targetType: target.type,
        targetId: target.id,
        reason: reason,
        details: details,
      },
      now,
    );
  }

  router.post(
    "/moderation/:targetType/:targetId/hide",
    requirePermission("moderation:act"),
    (req, res) => {
      const account = signedInAccount(res);
      const action = actionFor(req, res);
      if (action === null) {
        return;
      }
      if (action.target.visibility !== "visible") {
        res.status(409).json({ error: "This post is already hidden or was removed." });
        return;
      }
      const now = clock();
      setVisibility(db, action.target.type, action.target.id, "hidden");
      const closed = closeReports(
        db,
        action.target.type,
        action.target.id,
        "resolved",
        account.id,
        now,
      );
      record(account.id, "content.hide", action.target, action.reason, { reports: closed }, now);
      res.json({ status: "hidden", reportsClosed: closed });
    },
  );

  router.post(
    "/moderation/:targetType/:targetId/restore",
    requirePermission("moderation:act"),
    (req, res) => {
      const account = signedInAccount(res);
      const action = actionFor(req, res);
      if (action === null) {
        return;
      }
      if (action.target.visibility !== "hidden") {
        res.status(409).json({ error: "This post isn't hidden." });
        return;
      }
      const now = clock();
      setVisibility(db, action.target.type, action.target.id, "visible");
      record(account.id, "content.restore", action.target, action.reason, null, now);
      res.json({ status: "restored" });
    },
  );

  router.post(
    "/moderation/:targetType/:targetId/dismiss",
    requirePermission("moderation:act"),
    (req, res) => {
      const account = signedInAccount(res);
      const action = actionFor(req, res);
      if (action === null) {
        return;
      }
      const now = clock();
      const closed = closeReports(
        db,
        action.target.type,
        action.target.id,
        "dismissed",
        account.id,
        now,
      );
      if (closed === 0) {
        res.status(409).json({ error: "There are no open reports on this post." });
        return;
      }
      record(account.id, "reports.dismiss", action.target, action.reason, { reports: closed }, now);
      res.json({ status: "dismissed", reportsClosed: closed });
    },
  );

  return router;
}
