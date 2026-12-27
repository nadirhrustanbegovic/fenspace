// Uploading, editing, removing, voting on and opening study notes (mounted at /api).
//
// POST   /uploads?name=file.pdf  the PDF itself as the request body (Content-Type
//                                application/pdf), read by express.raw() (D-48)
// POST   /notes                  the form as JSON, with the uploadId from the step above
// PATCH  /notes/:noteId          the author changes the title and description
// DELETE /notes/:noteId          the author removes the note; its file is deleted (D-18)
// PUT    /notes/:noteId/vote     { "voted": true | false }
// GET    /notes/:noteId/file     the PDF, for signed-in students (?download=1 to save it)
//
// Every rule is checked here, whatever the page shows: who may do what, the file's content,
// the input and how often.

import express from "express";
import { findOffering, loadCatalog } from "../catalog.ts";
import type { Clock } from "../clock.ts";
import type { Config } from "../config.ts";
import type { Db } from "../database.ts";
import {
  addPendingUpload,
  cleanFileName,
  contentDisposition,
  deleteStoredFile,
  findPendingUpload,
  forgetPendingUpload,
  looksLikePdf,
  MAX_NOTE_FILE_BYTES,
  MAX_NOTE_FILE_LABEL,
  newStorageKey,
  PDF_TYPE,
  readStoredFile,
  removeExpiredUploads,
  saveFile,
} from "../files.ts";
import { requirePermission, requireViewer, signedInAccount } from "../middleware.ts";
import {
  checkNewNote,
  checkNoteDetails,
  createNote,
  findNote,
  markNoteRemoved,
  toNoteViews,
  updateNoteDetails,
  type NoteRow,
} from "../notes.ts";
import { can } from "../permissions.ts";
import { createRateLimiter } from "../rate-limit.ts";
import { bodyOf, toId } from "../validation.ts";
import { setVote, votersOf } from "../votes.ts";

/** D-15: 10 notes per student per hour. Choosing files is allowed a little more often. */
const NOTES_PER_HOUR = 10;
const UPLOADS_PER_HOUR = 20;
const HOUR_MS = 60 * 60 * 1000;

const TOO_LARGE = `The file is larger than ${MAX_NOTE_FILE_LABEL}.`;
const ONLY_PDF = "Only PDF files can be uploaded for now.";
const NOTE_NOT_FOUND = "This note doesn't exist or was removed.";

export function noteRoutes(config: Config, db: Db, clock: Clock): express.Router {
  const router = express.Router();
  const uploadLimiter = createRateLimiter(UPLOADS_PER_HOUR, HOUR_MS);
  const noteLimiter = createRateLimiter(NOTES_PER_HOUR, HOUR_MS);

  // Reads a PDF request body into req.body as bytes (a Buffer). Other types are left unread.
  const readPdfBody = express.raw({ type: PDF_TYPE, limit: MAX_NOTE_FILE_BYTES });

  function tooOften(res: express.Response, retryAfterSeconds: number, what: string): void {
    const minutes = Math.ceil(retryAfterSeconds / 60);
    res.status(429).json({
      error: `You've ${what} a lot recently. Try again in ${minutes} ${minutes === 1 ? "minute" : "minutes"}.`,
      retryAfterSeconds: retryAfterSeconds,
    });
  }

  /** The note from the URL, or null after sending a 404 (removed notes count as gone). */
  function noteFor(req: express.Request, res: express.Response): NoteRow | null {
    const noteId = toId(req.params.noteId);
    const note = noteId === null ? null : findNote(db, noteId);
    if (note === null || note.visibility === "removed") {
      res.status(404).json({ error: NOTE_NOT_FOUND });
      return null;
    }
    return note;
  }

  // Step 1: the file. Rate limit first, so nobody can make the server read 20 MB over and over.
  router.post(
    "/uploads",
    requirePermission("content:create"),
    (req, res, next) => {
      const limit = uploadLimiter.consume(String(signedInAccount(res).id));
      if (!limit.allowed) {
        tooOften(res, limit.retryAfterSeconds, "uploaded files");
        return;
      }
      next();
    },
    (req, res, next) => {
      readPdfBody(req, res, (error: unknown) => {
        if (typeof error === "object" && error !== null && "type" in error) {
          if (error.type === "entity.too.large") {
            res.status(413).json({ error: TOO_LARGE, fields: { file: TOO_LARGE } });
            return;
          }
        }
        next(error);
      });
    },
    (req, res) => {
      if (!Buffer.isBuffer(req.body)) {
        res.status(415).json({ error: ONLY_PDF, fields: { file: ONLY_PDF } });
        return;
      }
      const bytes = req.body;
      let problem: string | null = null;
      if (bytes.length === 0) {
        problem = "The file is empty.";
      } else if (!looksLikePdf(bytes)) {
        problem = "This file doesn't look like a valid PDF.";
      }
      if (problem !== null) {
        res.status(400).json({ error: problem, fields: { file: problem } });
        return;
      }

      const account = signedInAccount(res);
      const now = clock();
      removeExpiredUploads(db, config.uploadsDir, now);
      const storageKey = newStorageKey();
      saveFile(config.uploadsDir, storageKey, bytes);
      const upload = addPendingUpload(
        db,
        {
          studentId: account.id,
          storageKey: storageKey,
          fileName: cleanFileName(req.query.name),
          sizeBytes: bytes.length,
        },
        now,
      );
      res.status(201).json({
        upload: { id: upload.id, fileName: upload.fileName, sizeBytes: upload.sizeBytes },
      });
    },
  );

  // Step 2: the form. The note is created only when everything is valid.
  router.post("/notes", requirePermission("content:create"), (req, res) => {
    const account = signedInAccount(res);
    const now = clock();
    const checked = checkNewNote(bodyOf(req.body));
    const values = checked.values;
    const errors = checked.errors;

    let courseId: number | null = null;
    if (values.offeringId !== null && values.weekNumber !== null) {
      const catalog = loadCatalog(db);
      const offering = findOffering(catalog, values.offeringId);
      if (
        offering === null ||
        values.weekNumber > catalog.periodById[offering.periodId].weekCount
      ) {
        errors.weekNumber = "Choose a week from the list.";
      } else {
        courseId = offering.courseId;
      }
    }
    const upload =
      values.uploadId === null ? null : findPendingUpload(db, values.uploadId, account.id, now);
    if (values.uploadId !== null && upload === null) {
      errors.file = "The uploaded file has expired. Please choose it again.";
    }
    if (
      Object.keys(errors).length > 0 ||
      upload === null ||
      courseId === null ||
      values.offeringId === null ||
      values.weekNumber === null
    ) {
      res.status(400).json({ error: "Please fix the highlighted fields.", fields: errors });
      return;
    }

    const limit = noteLimiter.consume(String(account.id));
    if (!limit.allowed) {
      tooOften(res, limit.retryAfterSeconds, "shared notes");
      return;
    }

    let noteId = 0;
    db.exec("BEGIN");
    try {
      noteId = createNote(
        db,
        {
          studentId: account.id,
          offeringId: values.offeringId,
          weekNumber: values.weekNumber,
          title: values.title,
          description: values.description,
          storageKey: upload.storageKey,
          fileName: upload.fileName,
          sizeBytes: upload.sizeBytes,
        },
        now,
      );
      forgetPendingUpload(db, upload.id);
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
    res.status(201).json({
      noteId: noteId,
      courseId: courseId,
      offeringId: values.offeringId,
      weekNumber: values.weekNumber,
    });
  });

  router.patch("/notes/:noteId", requireViewer, (req, res) => {
    const account = signedInAccount(res);
    const note = noteFor(req, res);
    if (note === null) {
      return;
    }
    if (note.visibility !== "visible") {
      res.status(404).json({ error: NOTE_NOT_FOUND });
      return;
    }
    if (note.student_id !== account.id) {
      res.status(403).json({ error: "You can only edit your own notes." });
      return;
    }
    const checked = checkNoteDetails(bodyOf(req.body));
    if (Object.keys(checked.errors).length > 0) {
      res.status(400).json({ error: "Please fix the highlighted fields.", fields: checked.errors });
      return;
    }
    updateNoteDetails(db, note.note_id, checked.values, clock());
    const updated = findNote(db, note.note_id) as NoteRow;
    res.json({ note: toNoteViews(db, account, [updated])[0] });
  });

  router.delete("/notes/:noteId", requireViewer, (req, res) => {
    const account = signedInAccount(res);
    const note = noteFor(req, res);
    if (note === null) {
      return;
    }
    if (note.student_id !== account.id) {
      res.status(403).json({ error: "You can only remove your own notes." });
      return;
    }
    markNoteRemoved(db, note.note_id, clock());
    deleteStoredFile(config.uploadsDir, note.file_path);
    res.json({ status: "removed" });
  });

  router.put("/notes/:noteId/vote", requirePermission("content:vote"), (req, res) => {
    const account = signedInAccount(res);
    const voted = bodyOf(req.body).voted;
    if (typeof voted !== "boolean") {
      res.status(400).json({ error: 'Send "voted" as true or false.' });
      return;
    }
    const note = noteFor(req, res);
    if (note === null) {
      return;
    }
    if (note.visibility !== "visible") {
      res.status(404).json({ error: NOTE_NOT_FOUND });
      return;
    }
    if (note.student_id === account.id) {
      res.status(403).json({ error: "You can't vote for your own notes." });
      return;
    }
    setVote(db, "note", note.note_id, account.id, voted, clock());
    const voters = votersOf(db, "note", note.note_id);
    res.json({ voteCount: voters.length, voted: voters.indexOf(account.id) !== -1 });
  });

  // Moderators can still open notes they hid, to review them (D-41).
  router.get("/notes/:noteId/file", requireViewer, (req, res) => {
    const account = signedInAccount(res);
    const noteId = toId(req.params.noteId);
    const note = noteId === null ? null : findNote(db, noteId);
    const allowed =
      note !== null &&
      (note.visibility === "visible" ||
        (note.visibility === "hidden" && can(account.role, "moderation:review")));
    const bytes =
      allowed && note !== null ? readStoredFile(config.uploadsDir, note.file_path) : null;
    if (note === null || bytes === null) {
      res.status(404).json({ error: "This file isn't available." });
      return;
    }
    res.setHeader("Content-Type", PDF_TYPE);
    res.setHeader(
      "Content-Disposition",
      contentDisposition(note.file_name, req.query.download === "1"),
    );
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.send(bytes);
  });

  return router;
}
