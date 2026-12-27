// Home, Top Contributors, profiles and search, for signed-in students (mounted at /api, D-39
// and D-40).
//
// GET   /home                 followed courses, recent activity in them and "For you"
// PUT   /home/seen            { upTo } marks activity up to that time as seen ("New" markers)
// GET   /contributors         ?period=all for all time; this semester otherwise
// GET   /profile              the signed-in student's own profile, with private details
// PATCH /profile              { programId, yearOfStudy } change program and year
// GET   /people/:profileId    a student's public profile
// GET   /search               ?q=words

import express from "express";
import { findAccountByPublicId, findProgramName, updateStudyDetails } from "../accounts.ts";
import { homeView, markActivitySeen } from "../activity.ts";
import { loadCatalog } from "../catalog.ts";
import { todayOf, type Clock } from "../clock.ts";
import { leaderboard, toLeaderboardPeriod } from "../contributors.ts";
import type { Db } from "../database.ts";
import { requireViewer, signedInAccount } from "../middleware.ts";
import { ownProfile, profileView } from "../profiles.ts";
import { search } from "../search.ts";
import { bodyOf, checkStudyDetails } from "../validation.ts";

const FIX_FIELDS = "Please fix the highlighted fields.";

export function communityRoutes(db: Db, clock: Clock): express.Router {
  const router = express.Router();

  router.get("/home", requireViewer, (req, res) => {
    res.json(homeView(db, loadCatalog(db), signedInAccount(res), clock()));
  });

  router.put("/home/seen", requireViewer, (req, res) => {
    const upTo = bodyOf(req.body).upTo;
    const time = typeof upTo === "string" ? new Date(upTo) : null;
    if (time === null || Number.isNaN(time.getTime())) {
      res.status(400).json({
        error: FIX_FIELDS,
        fields: { upTo: "Send the time Home was loaded, as an ISO date." },
      });
      return;
    }
    markActivitySeen(db, signedInAccount(res).id, time, clock());
    res.json({ status: "seen" });
  });

  router.get("/contributors", requireViewer, (req, res) => {
    res.json(
      leaderboard(
        db,
        loadCatalog(db),
        signedInAccount(res),
        toLeaderboardPeriod(req.query.period),
        todayOf(clock),
      ),
    );
  });

  router.get("/profile", requireViewer, (req, res) => {
    res.json(ownProfile(db, loadCatalog(db), signedInAccount(res), todayOf(clock)));
  });

  router.patch("/profile", requireViewer, (req, res) => {
    const checked = checkStudyDetails(bodyOf(req.body));
    if (checked.programId !== null && findProgramName(db, checked.programId) === null) {
      checked.errors.programId = "Choose a program from the list.";
    }
    if (checked.programId === null || Object.keys(checked.errors).length > 0) {
      res.status(400).json({ error: FIX_FIELDS, fields: checked.errors });
      return;
    }
    updateStudyDetails(db, signedInAccount(res).id, checked.programId, checked.yearOfStudy);
    res.json({ status: "saved" });
  });

  router.get("/people/:profileId", requireViewer, (req, res) => {
    const profileId = req.params.profileId;
    const account = typeof profileId === "string" ? findAccountByPublicId(db, profileId) : null;
    // Suspended students have no public profile.
    if (account === null || account.status !== "active") {
      res.status(404).json({ error: "This profile doesn't exist." });
      return;
    }
    res.json(profileView(db, loadCatalog(db), signedInAccount(res), account, todayOf(clock)));
  });

  router.get("/search", requireViewer, (req, res) => {
    res.json(search(db, loadCatalog(db), req.query.q));
  });

  return router;
}
