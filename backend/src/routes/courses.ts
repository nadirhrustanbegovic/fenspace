// Courses and their weekly notes, for signed-in students (mounted at /api/courses).
//
// GET /                          every course, for the Courses directory
// GET /:courseId                 the course and its semesters (?offering=ID picks one)
// GET /:courseId/notes           ... plus one entry per teaching week with its top note
// GET /:courseId/notes/weeks/:n  ... plus every note of week n
// PUT /:courseId/follow          { following } follow the course or stop following it (D-40)
//
// Without ?offering, the semester running today is used (or the latest one).

import express from "express";
import { listProgramGroups } from "../accounts.ts";
import {
  getCourseContext,
  listDirectory,
  loadCatalog,
  type Catalog,
  type CourseContext,
} from "../catalog.ts";
import { todayOf, type Clock } from "../clock.ts";
import type { Db } from "../database.ts";
import { followedCourseIds, isFollowing, setFollowing } from "../follows.ts";
import { requireViewer, signedInAccount } from "../middleware.ts";
import { weeklyOverview, weekNotes } from "../notes.ts";
import { bodyOf, toId } from "../validation.ts";

export const COURSE_NOT_FOUND = "This course doesn't exist.";

/**
 * The course (from :courseId) and semester (from ?offering) the request asks for, and whether
 * the signed-in student follows the course. Sends a 404 and returns null when either is unknown.
 */
export function courseContextFor(
  db: Db,
  catalog: Catalog,
  today: string,
  req: express.Request,
  res: express.Response,
): CourseContext | null {
  const courseId = toId(req.params.courseId);
  if (courseId === null || !catalog.courseById[courseId]) {
    res.status(404).json({ error: COURSE_NOT_FOUND });
    return null;
  }
  let offeringId: number | null = null;
  if (req.query.offering !== undefined) {
    offeringId = toId(req.query.offering);
  }
  const context =
    req.query.offering !== undefined && offeringId === null
      ? null
      : getCourseContext(
          catalog,
          courseId,
          offeringId,
          today,
          isFollowing(db, signedInAccount(res).id, courseId),
        );
  if (context === null) {
    res.status(404).json({ error: "This semester isn't listed for this course." });
    return null;
  }
  return context;
}

export function courseRoutes(db: Db, clock: Clock): express.Router {
  const router = express.Router();
  router.use(requireViewer);

  function contextFor(req: express.Request, res: express.Response): CourseContext | null {
    return courseContextFor(db, loadCatalog(db), todayOf(clock), req, res);
  }

  router.get("/", (req, res) => {
    const catalog = loadCatalog(db);
    const followed = followedCourseIds(db, catalog, signedInAccount(res).id);
    res.json({ courses: listDirectory(db, catalog, followed), programs: listProgramGroups(db) });
  });

  router.get("/:courseId", (req, res) => {
    const context = contextFor(req, res);
    if (context !== null) {
      res.json(context);
    }
  });

  router.get("/:courseId/notes", (req, res) => {
    const context = contextFor(req, res);
    if (context === null) {
      return;
    }
    const selected = context.selected;
    res.json({
      course: context.course,
      offerings: context.offerings,
      selected: selected,
      weeks:
        selected === null
          ? []
          : weeklyOverview(db, signedInAccount(res), selected.id, selected.weekCount),
    });
  });

  router.get("/:courseId/notes/weeks/:week", (req, res) => {
    const context = contextFor(req, res);
    if (context === null) {
      return;
    }
    const selected = context.selected;
    const weekNumber = toId(req.params.week);
    if (selected === null || weekNumber === null || weekNumber > selected.weekCount) {
      res.status(404).json({ error: "This week doesn't exist for this semester." });
      return;
    }
    res.json({
      course: context.course,
      offerings: context.offerings,
      selected: selected,
      week: {
        weekNumber: weekNumber,
        notes: weekNotes(db, signedInAccount(res), selected.id, weekNumber),
      },
    });
  });

  router.put("/:courseId/follow", (req, res) => {
    const courseId = toId(req.params.courseId);
    if (courseId === null || !loadCatalog(db).courseById[courseId]) {
      res.status(404).json({ error: COURSE_NOT_FOUND });
      return;
    }
    const following = bodyOf(req.body).following;
    if (typeof following !== "boolean") {
      res.status(400).json({
        error: "Please fix the highlighted fields.",
        fields: { following: "Send true to follow the course or false to stop following it." },
      });
      return;
    }
    setFollowing(db, signedInAccount(res).id, courseId, following, clock());
    res.json({ following: following });
  });

  return router;
}
