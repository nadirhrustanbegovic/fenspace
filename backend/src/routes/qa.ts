// Course overview, difficulty ratings and course Q&A, for signed-in students (mounted at /api).
//
// GET    /courses/:courseId/overview      the semester's overview and the course's difficulty
// PUT    /offerings/:offeringId/rating    { score } rate a semester's difficulty (1 to 5)
// GET    /courses/:courseId/faq           the course's FAQ
// POST   /courses/:courseId/faq           { title, details } moderators add an FAQ entry
// GET    /courses/:courseId/discussion    ?sort=latest|popular|unanswered&page=N
// POST   /courses/:courseId/questions     { title, details, offeringId } ask a question
// GET    /questions/:questionId           a question with its answers and replies
// PATCH  /questions/:questionId           { title, details } the asker (FAQ: moderators)
// DELETE /questions/:questionId           the asker
// POST   /questions/:questionId/promote   moderators move a discussion question into the FAQ
// PUT    /questions/:questionId/lock      { locked, reason } moderators
// PUT    /questions/:questionId/accepted  { answerId } the asker; null clears it
// PUT    /questions/:questionId/vote      { voted } discussion questions only
// POST   /questions/:questionId/answers   { body, offeringId }
// PATCH, DELETE /answers/:answerId        the author
// PUT    /answers/:answerId/vote          { voted }
// POST   /answers/:answerId/replies       { body }
// PATCH, DELETE /replies/:replyId         the author
// PUT    /replies/:replyId/vote           { voted }
//
// The course pages also accept ?offering=ID to pick the semester, like the notes pages.
// Every rule is checked here, whatever the page shows: who may edit, accept, lock or vote.

import express from "express";
import type { Account } from "../accounts.ts";
import { recordAudit } from "../audit.ts";
import { findOffering, loadCatalog, periodStatus, type Catalog } from "../catalog.ts";
import { todayOf, type Clock } from "../clock.ts";
import type { Db } from "../database.ts";
import { requirePermission, requireViewer, signedInAccount } from "../middleware.ts";
import { checkActionReason } from "../moderation.ts";
import { findOverview } from "../overviews.ts";
import { can } from "../permissions.ts";
import {
  checkAnswerText,
  checkNewAnswer,
  checkNewQuestion,
  checkQuestionText,
  checkReplyText,
  createAnswer,
  createQuestion,
  createReply,
  discussionPage,
  faqEntries,
  markAnswerRemoved,
  markQuestionRemoved,
  markReplyRemoved,
  promoteQuestion,
  setAcceptedAnswer,
  setQuestionLocked,
  threadView,
  toDiscussionSort,
  updateAnswerText,
  updateQuestionText,
  updateReplyText,
  visibleAnswer,
  visibleQuestion,
  visibleReply,
  type QuestionRow,
} from "../qa.ts";
import { createRateLimiter, tooOftenMessage } from "../rate-limit.ts";
import { courseDifficulty, saveRating, toScore } from "../ratings.ts";
import { bodyOf, toId, type FieldErrors } from "../validation.ts";
import { setVote, votersOf, type VoteTarget } from "../votes.ts";
import { COURSE_NOT_FOUND, courseContextFor } from "./courses.ts";

/** D-26: 30 questions, answers and replies together per student per hour. */
const POSTS_PER_HOUR = 30;
const HOUR_MS = 60 * 60 * 1000;

const FIX_FIELDS = "Please fix the highlighted fields.";
const QUESTION_NOT_FOUND = "This question doesn't exist or was removed.";
const ANSWER_NOT_FOUND = "This answer doesn't exist or was removed.";
const REPLY_NOT_FOUND = "This reply doesn't exist or was removed.";
const LOCKED = "This discussion is locked, so it doesn't take new answers or replies.";
const CHOOSE_SEMESTER = "Choose a semester from the list.";

export function qaRoutes(db: Db, clock: Clock): express.Router {
  const router = express.Router();
  const postLimiter = createRateLimiter(POSTS_PER_HOUR, HOUR_MS);

  function invalid(res: express.Response, errors: FieldErrors): boolean {
    if (Object.keys(errors).length === 0) {
      return false;
    }
    res.status(400).json({ error: FIX_FIELDS, fields: errors });
    return true;
  }

  /** Counts a post; sends a 429 and returns false when the student posted too often. */
  function mayPost(res: express.Response, account: Account): boolean {
    const limit = postLimiter.consume(String(account.id));
    if (!limit.allowed) {
      res.status(429).json({
        error: tooOftenMessage(limit.retryAfterSeconds, "posted"),
        retryAfterSeconds: limit.retryAfterSeconds,
      });
    }
    return limit.allowed;
  }

  /** The offering, if the student chose one, must be a semester of this course. */
  function belongsToCourse(catalog: Catalog, offeringId: number | null, courseId: number): boolean {
    if (offeringId === null) {
      return true;
    }
    const offering = findOffering(catalog, offeringId);
    return offering !== null && offering.courseId === courseId;
  }

  function courseIdOf(
    catalog: Catalog,
    req: express.Request,
    res: express.Response,
  ): number | null {
    const courseId = toId(req.params.courseId);
    if (courseId === null || !catalog.courseById[courseId]) {
      res.status(404).json({ error: COURSE_NOT_FOUND });
      return null;
    }
    return courseId;
  }

  function questionFor(catalog: Catalog, req: express.Request, res: express.Response) {
    const questionId = toId(req.params.questionId);
    const question = questionId === null ? null : visibleQuestion(db, catalog, questionId);
    if (question === null) {
      res.status(404).json({ error: QUESTION_NOT_FOUND });
    }
    return question;
  }

  function answerFor(catalog: Catalog, req: express.Request, res: express.Response) {
    const answerId = toId(req.params.answerId);
    const found = answerId === null ? null : visibleAnswer(db, catalog, answerId);
    if (found === null) {
      res.status(404).json({ error: ANSWER_NOT_FOUND });
    }
    return found;
  }

  function replyFor(catalog: Catalog, req: express.Request, res: express.Response) {
    const replyId = toId(req.params.replyId);
    const found = replyId === null ? null : visibleReply(db, catalog, replyId);
    if (found === null) {
      res.status(404).json({ error: REPLY_NOT_FOUND });
    }
    return found;
  }

  /** Reads { voted } and sets the vote; nobody votes for their own content. */
  function vote(
    req: express.Request,
    res: express.Response,
    target: VoteTarget,
    targetId: number,
    authorId: number,
    ownMessage: string,
  ): void {
    const account = signedInAccount(res);
    const voted = bodyOf(req.body).voted;
    if (typeof voted !== "boolean") {
      res.status(400).json({ error: 'Send "voted" as true or false.' });
      return;
    }
    if (authorId === account.id) {
      res.status(403).json({ error: ownMessage });
      return;
    }
    setVote(db, target, targetId, account.id, voted, clock());
    const voters = votersOf(db, target, targetId);
    res.json({ voteCount: voters.length, voted: voters.indexOf(account.id) !== -1 });
  }

  // ---------- Overview and difficulty ----------

  router.get("/courses/:courseId/overview", requireViewer, (req, res) => {
    const catalog = loadCatalog(db);
    const today = todayOf(clock);
    const context = courseContextFor(db, catalog, today, req, res);
    if (context === null) {
      return;
    }
    res.json({
      course: context.course,
      offerings: context.offerings,
      selected: context.selected,
      overview: context.selected === null ? null : findOverview(db, context.selected.id),
      difficulty: courseDifficulty(db, catalog, signedInAccount(res), context.course.id, today),
    });
  });

  router.put("/offerings/:offeringId/rating", requirePermission("rating:submit"), (req, res) => {
    const account = signedInAccount(res);
    const catalog = loadCatalog(db);
    const today = todayOf(clock);
    const offeringId = toId(req.params.offeringId);
    const offering = offeringId === null ? null : findOffering(catalog, offeringId);
    if (offering === null) {
      res.status(404).json({ error: "This semester isn't listed." });
      return;
    }
    const score = toScore(bodyOf(req.body).score);
    if (score === null) {
      res.status(400).json({
        error: FIX_FIELDS,
        fields: { score: "Choose a difficulty from 1 to 5." },
      });
      return;
    }
    if (offering.professorId === null) {
      res.status(400).json({ error: "No instructor is listed for this semester yet." });
      return;
    }
    if (periodStatus(catalog.periodById[offering.periodId], today) === "upcoming") {
      res.status(400).json({ error: "You can rate this semester once it has started." });
      return;
    }
    saveRating(
      db,
      {
        offeringId: offering.id,
        professorId: offering.professorId,
        studentId: account.id,
        score: score,
      },
      clock(),
    );
    res.json({ difficulty: courseDifficulty(db, catalog, account, offering.courseId, today) });
  });

  // ---------- FAQ ----------

  router.get("/courses/:courseId/faq", requireViewer, (req, res) => {
    const catalog = loadCatalog(db);
    const context = courseContextFor(db, catalog, todayOf(clock), req, res);
    if (context === null) {
      return;
    }
    const account = signedInAccount(res);
    res.json({
      course: context.course,
      offerings: context.offerings,
      selected: context.selected,
      faq: faqEntries(db, catalog, account, context.course.id),
      canManage: can(account.role, "faq:manage"),
    });
  });

  router.post("/courses/:courseId/faq", requirePermission("faq:manage"), (req, res) => {
    const catalog = loadCatalog(db);
    const courseId = courseIdOf(catalog, req, res);
    if (courseId === null) {
      return;
    }
    const checked = checkQuestionText(bodyOf(req.body), "faq");
    if (invalid(res, checked.errors)) {
      return;
    }
    const questionId = createQuestion(
      db,
      {
        courseId: courseId,
        offeringId: null,
        kind: "faq",
        studentId: signedInAccount(res).id,
        title: checked.values.title,
        details: checked.values.details,
      },
      clock(),
    );
    res.status(201).json({ questionId: questionId });
  });

  // ---------- Discussion ----------

  router.get("/courses/:courseId/discussion", requireViewer, (req, res) => {
    const catalog = loadCatalog(db);
    const context = courseContextFor(db, catalog, todayOf(clock), req, res);
    if (context === null) {
      return;
    }
    res.json({
      course: context.course,
      offerings: context.offerings,
      selected: context.selected,
      discussion: discussionPage(
        db,
        catalog,
        context.course.id,
        toDiscussionSort(req.query.sort),
        toId(req.query.page) ?? 1,
      ),
    });
  });

  router.post("/courses/:courseId/questions", requirePermission("content:create"), (req, res) => {
    const account = signedInAccount(res);
    const catalog = loadCatalog(db);
    const courseId = courseIdOf(catalog, req, res);
    if (courseId === null) {
      return;
    }
    const checked = checkNewQuestion(bodyOf(req.body));
    if (!belongsToCourse(catalog, checked.values.offeringId, courseId)) {
      checked.errors.offeringId = CHOOSE_SEMESTER;
    }
    if (invalid(res, checked.errors) || !mayPost(res, account)) {
      return;
    }
    const questionId = createQuestion(
      db,
      {
        courseId: courseId,
        offeringId: checked.values.offeringId,
        kind: "discussion",
        studentId: account.id,
        title: checked.values.title,
        details: checked.values.details,
      },
      clock(),
    );
    res.status(201).json({ questionId: questionId });
  });

  // ---------- One question ----------

  router.get("/questions/:questionId", requireViewer, (req, res) => {
    const catalog = loadCatalog(db);
    const question = questionFor(catalog, req, res);
    if (question !== null) {
      res.json(threadView(db, catalog, signedInAccount(res), question, todayOf(clock)));
    }
  });

  router.patch("/questions/:questionId", requireViewer, (req, res) => {
    const account = signedInAccount(res);
    const question = questionFor(loadCatalog(db), req, res);
    if (question === null) {
      return;
    }
    if (question.kind === "faq" && !can(account.role, "faq:manage")) {
      res.status(403).json({ error: "Only moderators can edit FAQ entries." });
      return;
    }
    if (question.kind !== "faq" && question.student_id !== account.id) {
      res.status(403).json({ error: "You can only edit your own questions." });
      return;
    }
    const checked = checkQuestionText(
      bodyOf(req.body),
      question.kind === "faq" ? "faq" : "discussion",
    );
    if (invalid(res, checked.errors)) {
      return;
    }
    updateQuestionText(db, question.question_id, checked.values, clock());
    res.json({ status: "saved" });
  });

  router.delete("/questions/:questionId", requireViewer, (req, res) => {
    const account = signedInAccount(res);
    const question = questionFor(loadCatalog(db), req, res);
    if (question === null) {
      return;
    }
    if (question.kind !== "discussion" || question.student_id !== account.id) {
      res.status(403).json({ error: "You can only remove your own questions." });
      return;
    }
    markQuestionRemoved(db, question.question_id, clock());
    res.json({ status: "removed", courseId: question.course_id });
  });

  router.post("/questions/:questionId/promote", requirePermission("faq:manage"), (req, res) => {
    const account = signedInAccount(res);
    const question = questionFor(loadCatalog(db), req, res);
    if (question === null) {
      return;
    }
    if (question.kind !== "discussion") {
      res.status(409).json({ error: "This question is already in the FAQ." });
      return;
    }
    const now = clock();
    promoteQuestion(db, question.question_id, account.id, now);
    recordAudit(
      db,
      {
        actorId: account.id,
        action: "question.promote",
        targetType: "question",
        targetId: question.question_id,
        reason: null,
        details: null,
      },
      now,
    );
    res.json({ status: "promoted" });
  });

  router.put("/questions/:questionId/lock", requirePermission("moderation:act"), (req, res) => {
    const account = signedInAccount(res);
    const body = bodyOf(req.body);
    const locked = body.locked;
    if (typeof locked !== "boolean") {
      res.status(400).json({ error: 'Send "locked" as true or false.' });
      return;
    }
    // Like every moderator action, locking needs a reason for the audit log (D-41, D-51).
    const checked = checkActionReason(body);
    if (Object.keys(checked.errors).length > 0) {
      res.status(400).json({ error: "Please fix the highlighted fields.", fields: checked.errors });
      return;
    }
    const question = questionFor(loadCatalog(db), req, res);
    if (question === null) {
      return;
    }
    if ((question.locked_at !== null) !== locked) {
      const now = clock();
      setQuestionLocked(db, question.question_id, locked, account.id, now);
      recordAudit(
        db,
        {
          actorId: account.id,
          action: locked ? "question.lock" : "question.unlock",
          targetType: "question",
          targetId: question.question_id,
          reason: checked.reason,
          details: null,
        },
        now,
      );
    }
    res.json({ locked: locked });
  });

  router.put("/questions/:questionId/accepted", requireViewer, (req, res) => {
    const account = signedInAccount(res);
    const catalog = loadCatalog(db);
    const body = bodyOf(req.body);
    const answerId = body.answerId === null ? null : toId(body.answerId);
    if (body.answerId !== null && answerId === null) {
      res.status(400).json({ error: 'Send "answerId" as an answer ID, or null to clear it.' });
      return;
    }
    const question = questionFor(catalog, req, res);
    if (question === null) {
      return;
    }
    if (question.kind !== "discussion") {
      res.status(400).json({ error: "FAQ entries don't have an accepted answer." });
      return;
    }
    if (question.student_id !== account.id) {
      res.status(403).json({ error: "Only the student who asked can accept an answer." });
      return;
    }
    if (answerId !== null) {
      const found = visibleAnswer(db, catalog, answerId);
      if (found === null || found.answer.question_id !== question.question_id) {
        res.status(400).json({ error: "Choose an answer to this question." });
        return;
      }
    }
    setAcceptedAnswer(db, question.question_id, answerId, clock());
    res.json({ acceptedAnswerId: answerId });
  });

  router.put("/questions/:questionId/vote", requirePermission("content:vote"), (req, res) => {
    const question = questionFor(loadCatalog(db), req, res);
    if (question === null) {
      return;
    }
    if (question.kind !== "discussion") {
      res.status(400).json({ error: "Vote for the answers of FAQ entries instead." });
      return;
    }
    vote(
      req,
      res,
      "question",
      question.question_id,
      question.student_id,
      "You can't vote for your own questions.",
    );
  });

  // ---------- Answers ----------

  router.post("/questions/:questionId/answers", requirePermission("content:create"), (req, res) => {
    const account = signedInAccount(res);
    const catalog = loadCatalog(db);
    const question: QuestionRow | null = questionFor(catalog, req, res);
    if (question === null) {
      return;
    }
    if (question.locked_at !== null) {
      res.status(409).json({ error: LOCKED });
      return;
    }
    const checked = checkNewAnswer(bodyOf(req.body));
    if (!belongsToCourse(catalog, checked.values.offeringId, question.course_id ?? 0)) {
      checked.errors.offeringId = CHOOSE_SEMESTER;
    }
    if (invalid(res, checked.errors) || !mayPost(res, account)) {
      return;
    }
    const answerId = createAnswer(
      db,
      {
        questionId: question.question_id,
        studentId: account.id,
        offeringId: checked.values.offeringId,
        body: checked.values.body,
      },
      clock(),
    );
    res.status(201).json({ answerId: answerId });
  });

  router.patch("/answers/:answerId", requireViewer, (req, res) => {
    const found = answerFor(loadCatalog(db), req, res);
    if (found === null) {
      return;
    }
    if (found.answer.student_id !== signedInAccount(res).id) {
      res.status(403).json({ error: "You can only edit your own answers." });
      return;
    }
    const checked = checkAnswerText(bodyOf(req.body));
    if (invalid(res, checked.errors)) {
      return;
    }
    updateAnswerText(db, found.answer.answer_id, checked.values.body, clock());
    res.json({ status: "saved" });
  });

  router.delete("/answers/:answerId", requireViewer, (req, res) => {
    const found = answerFor(loadCatalog(db), req, res);
    if (found === null) {
      return;
    }
    if (found.answer.student_id !== signedInAccount(res).id) {
      res.status(403).json({ error: "You can only remove your own answers." });
      return;
    }
    markAnswerRemoved(db, found.answer, found.question, clock());
    res.json({ status: "removed" });
  });

  router.put("/answers/:answerId/vote", requirePermission("content:vote"), (req, res) => {
    const found = answerFor(loadCatalog(db), req, res);
    if (found !== null) {
      vote(
        req,
        res,
        "answer",
        found.answer.answer_id,
        found.answer.student_id,
        "You can't vote for your own answers.",
      );
    }
  });

  // ---------- Replies ----------

  router.post("/answers/:answerId/replies", requirePermission("content:create"), (req, res) => {
    const account = signedInAccount(res);
    const found = answerFor(loadCatalog(db), req, res);
    if (found === null) {
      return;
    }
    if (found.question.locked_at !== null) {
      res.status(409).json({ error: LOCKED });
      return;
    }
    const checked = checkReplyText(bodyOf(req.body));
    if (invalid(res, checked.errors) || !mayPost(res, account)) {
      return;
    }
    const replyId = createReply(
      db,
      { answerId: found.answer.answer_id, studentId: account.id, body: checked.values.body },
      clock(),
    );
    res.status(201).json({ replyId: replyId });
  });

  router.patch("/replies/:replyId", requireViewer, (req, res) => {
    const found = replyFor(loadCatalog(db), req, res);
    if (found === null) {
      return;
    }
    if (found.reply.student_id !== signedInAccount(res).id) {
      res.status(403).json({ error: "You can only edit your own replies." });
      return;
    }
    const checked = checkReplyText(bodyOf(req.body));
    if (invalid(res, checked.errors)) {
      return;
    }
    updateReplyText(db, found.reply.reply_id, checked.values.body, clock());
    res.json({ status: "saved" });
  });

  router.delete("/replies/:replyId", requireViewer, (req, res) => {
    const found = replyFor(loadCatalog(db), req, res);
    if (found === null) {
      return;
    }
    if (found.reply.student_id !== signedInAccount(res).id) {
      res.status(403).json({ error: "You can only remove your own replies." });
      return;
    }
    markReplyRemoved(db, found.reply.reply_id, clock());
    res.json({ status: "removed" });
  });

  router.put("/replies/:replyId/vote", requirePermission("content:vote"), (req, res) => {
    const found = replyFor(loadCatalog(db), req, res);
    if (found !== null) {
      vote(
        req,
        res,
        "reply",
        found.reply.reply_id,
        found.reply.student_id,
        "You can't vote for your own replies.",
      );
    }
  });

  return router;
}
