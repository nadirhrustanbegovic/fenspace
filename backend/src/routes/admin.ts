// Admin tools (mounted at /api/admin, D-41 and D-51). Every route checks the permission on the
// server; the admin pages only show what the permission allows.
//
// GET  /summary                         open reports and which admin areas the viewer may use
// GET  /accounts                        ?q=name or email                         (roles:manage)
// PUT  /accounts/:profileId/role        { role, reason } student or moderator
// PUT  /accounts/:profileId/status      { status, reason } active or suspended
// PUT  /accounts/:profileId/name        { displayName, reason }
// GET  /audit                           ?page=N, newest first                      (audit:read)
// GET  /catalog/semesters                                                      (catalog:manage)
// PUT  /catalog/semesters/:semesterId   { startsOn, endsOn, weekCount }
// GET  /catalog/courses/:courseId       offerings, free semesters and professors
// POST /catalog/courses/:courseId/offerings  { semesterId, professorId }
// PUT  /catalog/offerings/:offeringId   { professorId } (null for none)
// GET  /catalog/offerings/:offeringId/overview
// PUT  /catalog/offerings/:offeringId/overview  { assessment, attendance, resources, advice }
//
// Account actions need a reason; catalog edits are recorded without one (D-41).

import express from "express";
import { findAccountByPublicId, renameAccount, setAccountRole, type Account } from "../accounts.ts";
import {
  auditPage,
  changeStatus,
  searchAccounts,
  toAccountAdminView,
  toAssignableRole,
} from "../admin.ts";
import { recordAudit } from "../audit.ts";
import {
  checkProfessor,
  checkSemesterUpdate,
  courseAdminView,
  createOffering,
  overviewToForm,
  parseOverviewForm,
  saveOverview,
  semesterViews,
  setOfferingProfessor,
  updateSemester,
} from "../catalog-admin.ts";
import { findOffering, loadCatalog, type Catalog, type Offering } from "../catalog.ts";
import { todayOf, type Clock } from "../clock.ts";
import type { Db } from "../database.ts";
import { requirePermission, signedInAccount } from "../middleware.ts";
import { checkActionReason, openReportCount } from "../moderation.ts";
import { findOverview } from "../overviews.ts";
import { can } from "../permissions.ts";
import {
  bodyOf,
  checkDisplayName,
  cleanDisplayName,
  toId,
  type FieldErrors,
} from "../validation.ts";

const FIX_FIELDS = "Please fix the highlighted fields.";

export function adminRoutes(db: Db, clock: Clock): express.Router {
  const router = express.Router();

  router.get("/summary", requirePermission("moderation:review"), (req, res) => {
    const role = signedInAccount(res).role;
    res.json({
      openReportCount: openReportCount(db),
      areas: {
        moderation: can(role, "moderation:review"),
        faq: can(role, "faq:manage"),
        users: can(role, "roles:manage"),
        catalog: can(role, "catalog:manage"),
        audit: can(role, "audit:read"),
      },
    });
  });

  // ---------- Accounts ----------

  router.get("/accounts", requirePermission("roles:manage"), (req, res) => {
    res.json(searchAccounts(db, signedInAccount(res), req.query.q));
  });

  /**
   * The account named in the URL and the admin's reason, plus any other field errors. Nobody
   * changes their own account or another admin's. Null after an error response.
   */
  function accountAction(
    req: express.Request,
    res: express.Response,
    fieldErrors: FieldErrors,
  ): { account: Account; reason: string } | null {
    const viewer = signedInAccount(res);
    const profileId = req.params.profileId;
    const account = typeof profileId === "string" ? findAccountByPublicId(db, profileId) : null;
    if (account === null) {
      res.status(404).json({ error: "This account doesn't exist." });
      return null;
    }
    if (account.id === viewer.id) {
      res.status(403).json({ error: "You can't change your own account." });
      return null;
    }
    if (account.role === "admin") {
      res.status(403).json({ error: "Admins are managed with the server command only." });
      return null;
    }
    const checked = checkActionReason(bodyOf(req.body));
    const errors: FieldErrors = {};
    for (const key in fieldErrors) {
      errors[key] = fieldErrors[key];
    }
    for (const key in checked.errors) {
      errors[key] = checked.errors[key];
    }
    if (Object.keys(errors).length > 0) {
      res.status(400).json({ error: FIX_FIELDS, fields: errors });
      return null;
    }
    return { account: account, reason: checked.reason };
  }

  function recordAccountChange(
    actorId: number,
    action: string,
    account: Account,
    reason: string,
    details: Record<string, string> | null,
  ) {
    recordAudit(
      db,
      {
        actorId: actorId,
        action: action,
        targetType: "account",
        targetId: account.id,
        reason: reason,
        details: details,
      },
      clock(),
    );
  }

  /** The account after the change, as the users page shows it. */
  function sendAccount(res: express.Response, account: Account, changed: boolean) {
    const fresh = findAccountByPublicId(db, account.publicId) ?? account;
    res.json({
      status: changed ? "saved" : "unchanged",
      account: toAccountAdminView(db, signedInAccount(res), fresh),
    });
  }

  router.put("/accounts/:profileId/role", requirePermission("roles:manage"), (req, res) => {
    const role = toAssignableRole(bodyOf(req.body).role);
    const action = accountAction(
      req,
      res,
      role === null ? { role: "Choose student or moderator." } : {},
    );
    if (action === null || role === null) {
      return;
    }
    const changed = action.account.role !== role;
    if (changed) {
      setAccountRole(db, action.account.id, role);
      recordAccountChange(signedInAccount(res).id, "account.role", action.account, action.reason, {
        from: action.account.role,
        to: role,
      });
    }
    sendAccount(res, action.account, changed);
  });

  router.put("/accounts/:profileId/status", requirePermission("roles:manage"), (req, res) => {
    const value = bodyOf(req.body).status;
    const status = value === "active" || value === "suspended" ? value : null;
    const action = accountAction(
      req,
      res,
      status === null ? { status: "Choose active or suspended." } : {},
    );
    if (action === null || status === null) {
      return;
    }
    const changed = action.account.status !== status;
    if (changed) {
      changeStatus(db, action.account, status);
      recordAccountChange(
        signedInAccount(res).id,
        status === "suspended" ? "account.suspend" : "account.reactivate",
        action.account,
        action.reason,
        null,
      );
    }
    sendAccount(res, action.account, changed);
  });

  router.put("/accounts/:profileId/name", requirePermission("roles:manage"), (req, res) => {
    const displayName = cleanDisplayName(bodyOf(req.body).displayName);
    const problem = checkDisplayName(displayName);
    const action = accountAction(req, res, problem === null ? {} : { displayName: problem });
    if (action === null) {
      return;
    }
    const changed = action.account.displayName !== displayName;
    if (changed) {
      renameAccount(db, action.account.id, displayName);
      recordAccountChange(
        signedInAccount(res).id,
        "account.rename",
        action.account,
        action.reason,
        {
          from: action.account.displayName,
          to: displayName,
        },
      );
    }
    sendAccount(res, action.account, changed);
  });

  // ---------- Audit log ----------

  router.get("/audit", requirePermission("audit:read"), (req, res) => {
    const page = toId(req.query.page) ?? 1;
    res.json(auditPage(db, loadCatalog(db), page));
  });

  // ---------- Catalog ----------

  function recordCatalogChange(
    actorId: number,
    action: string,
    targetType: string,
    targetId: number,
    details: Record<string, string | number | null>,
  ) {
    recordAudit(
      db,
      {
        actorId: actorId,
        action: action,
        targetType: targetType,
        targetId: targetId,
        reason: null,
        details: details,
      },
      clock(),
    );
  }

  router.get("/catalog/semesters", requirePermission("catalog:manage"), (req, res) => {
    res.json({ semesters: semesterViews(loadCatalog(db), todayOf(clock)) });
  });

  router.put("/catalog/semesters/:semesterId", requirePermission("catalog:manage"), (req, res) => {
    const catalog = loadCatalog(db);
    const semesterId = toId(req.params.semesterId);
    const period = semesterId === null ? undefined : catalog.periodById[semesterId];
    if (semesterId === null || period === undefined) {
      res.status(404).json({ error: "This semester doesn't exist." });
      return;
    }
    const checked = checkSemesterUpdate(bodyOf(req.body));
    if (Object.keys(checked.errors).length > 0) {
      res.status(400).json({ error: FIX_FIELDS, fields: checked.errors });
      return;
    }
    updateSemester(db, semesterId, checked.values);
    recordCatalogChange(signedInAccount(res).id, "semester.update", "semester", semesterId, {
      semester: period.label,
      startsOn: checked.values.startsOn,
      endsOn: checked.values.endsOn,
      weeks: checked.values.weekCount,
    });
    res.json({ status: "saved" });
  });

  /** The course named in the URL, or null after a 404 response. */
  function courseFor(req: express.Request, res: express.Response, catalog: Catalog) {
    const courseId = toId(req.params.courseId);
    const course = courseId === null ? undefined : catalog.courseById[courseId];
    if (course === undefined) {
      res.status(404).json({ error: "This course doesn't exist." });
      return null;
    }
    return course;
  }

  /** The offering named in the URL, or null after a 404 response. */
  function offeringFor(
    req: express.Request,
    res: express.Response,
    catalog: Catalog,
  ): Offering | null {
    const offeringId = toId(req.params.offeringId);
    const offering = offeringId === null ? null : findOffering(catalog, offeringId);
    if (offering === null) {
      res.status(404).json({ error: "This course offering doesn't exist." });
    }
    return offering;
  }

  router.get("/catalog/courses/:courseId", requirePermission("catalog:manage"), (req, res) => {
    const catalog = loadCatalog(db);
    const course = courseFor(req, res, catalog);
    if (course !== null) {
      res.json(courseAdminView(db, catalog, course.id, todayOf(clock)));
    }
  });

  router.post(
    "/catalog/courses/:courseId/offerings",
    requirePermission("catalog:manage"),
    (req, res) => {
      const catalog = loadCatalog(db);
      const course = courseFor(req, res, catalog);
      if (course === null) {
        return;
      }
      const body = bodyOf(req.body);
      const errors: FieldErrors = {};
      const semesterId = toId(body.semesterId);
      if (semesterId === null || catalog.periodById[semesterId] === undefined) {
        errors.semesterId = "Choose a semester.";
      } else if (
        catalog.offerings.filter(
          (offering) => offering.courseId === course.id && offering.periodId === semesterId,
        ).length > 0
      ) {
        errors.semesterId = "This course already has an offering in that semester.";
      }
      const professor = checkProfessor(catalog, body.professorId);
      if (professor.error !== null) {
        errors.professorId = professor.error;
      }
      if (semesterId === null || Object.keys(errors).length > 0) {
        res.status(400).json({ error: FIX_FIELDS, fields: errors });
        return;
      }
      const offeringId = createOffering(db, course.id, semesterId, professor.professorId);
      recordCatalogChange(signedInAccount(res).id, "offering.create", "offering", offeringId, {
        course: course.code,
        semester: catalog.periodById[semesterId].label,
        professorId: professor.professorId,
      });
      res.status(201).json({ offeringId: offeringId });
    },
  );

  router.put("/catalog/offerings/:offeringId", requirePermission("catalog:manage"), (req, res) => {
    const catalog = loadCatalog(db);
    const offering = offeringFor(req, res, catalog);
    if (offering === null) {
      return;
    }
    const professor = checkProfessor(catalog, bodyOf(req.body).professorId);
    if (professor.error !== null) {
      res.status(400).json({ error: FIX_FIELDS, fields: { professorId: professor.error } });
      return;
    }
    if (professor.professorId !== offering.professorId) {
      setOfferingProfessor(db, offering.id, professor.professorId);
      recordCatalogChange(signedInAccount(res).id, "offering.update", "offering", offering.id, {
        from: offering.professorId,
        to: professor.professorId,
      });
    }
    res.json({ status: "saved" });
  });

  router.get(
    "/catalog/offerings/:offeringId/overview",
    requirePermission("catalog:manage"),
    (req, res) => {
      const catalog = loadCatalog(db);
      const offering = offeringFor(req, res, catalog);
      if (offering === null) {
        return;
      }
      const course = catalog.courseById[offering.courseId];
      const overview = findOverview(db, offering.id);
      res.json({
        course: { id: course.id, code: course.code, title: course.title },
        offeringId: offering.id,
        periodLabel: catalog.periodById[offering.periodId].label,
        form: overviewToForm(overview),
        updatedAt: overview === null ? null : overview.updatedAt,
      });
    },
  );

  router.put(
    "/catalog/offerings/:offeringId/overview",
    requirePermission("catalog:manage"),
    (req, res) => {
      const catalog = loadCatalog(db);
      const offering = offeringFor(req, res, catalog);
      if (offering === null) {
        return;
      }
      const parsed = parseOverviewForm(bodyOf(req.body));
      if (Object.keys(parsed.errors).length > 0) {
        res.status(400).json({ error: FIX_FIELDS, fields: parsed.errors });
        return;
      }
      saveOverview(db, offering.id, parsed.sections, clock());
      const kinds = parsed.sections.map((section) => section.kind).join(", ");
      recordCatalogChange(signedInAccount(res).id, "overview.update", "offering", offering.id, {
        sections: kinds === "" ? "none" : kinds,
      });
      res.json({ status: "saved", sectionCount: parsed.sections.length });
    },
  );

  return router;
}
