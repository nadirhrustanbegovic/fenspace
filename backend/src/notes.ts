// Weekly study notes: rows of the notes table. A note belongs to one offering (a course in one
// semester) and one teaching week, and has one PDF file (files.ts).
//
// visibility: visible, hidden (by a moderator, can be restored) or removed (by its author,
// whose file is deleted, D-18). Only visible notes are listed, ranked or counted.

import type { Account } from "./accounts.ts";
import type { Db } from "./database.ts";
import { peopleLookup } from "./people.ts";
import { can } from "./permissions.ts";
import { compareByVotes } from "./ranking.ts";
import { contentKey, openReportKeysOf } from "./reported.ts";
import { checkText, cleanText, toId, type FieldErrors } from "./validation.ts";
import { votersOf } from "./votes.ts";

export type NoteRow = {
  note_id: number;
  title: string;
  file_path: string;
  file_name: string;
  file_size: number;
  upload_date: string | null;
  student_id: number;
  offering_id: number;
  week_number: number;
  description: string | null;
  visibility: string;
  updated_at: string | null;
};

/** What the pages show about a note. Never the author's email or the file's storage key. */
export type NoteView = {
  id: number;
  weekNumber: number;
  title: string;
  description: string | null;
  authorName: string;
  /** The author's public profile ID; null when there is no profile to open. */
  authorProfileId: string | null;
  createdAt: string;
  fileName: string;
  sizeBytes: number;
  voteCount: number;
  viewerHasVoted: boolean;
  isOwn: boolean;
  canVote: boolean;
  /** Report (students) or Hide (moderators), checked again by the server (D-51). */
  canReport: boolean;
  /** The viewer has an open report on the note. */
  reported: boolean;
  canHide: boolean;
};

export type WeekOverview = {
  weekNumber: number;
  submissionCount: number;
  /** The best-ranked note of the week, or null when there is none. */
  topNote: NoteView | null;
};

const COLUMNS =
  "note_id, title, file_path, file_name, file_size, upload_date, student_id, offering_id, " +
  "week_number, description, visibility, updated_at";

export function findNote(db: Db, noteId: number): NoteRow | null {
  const row = db.prepare(`SELECT ${COLUMNS} FROM notes WHERE note_id = ?`).get(noteId) as
    NoteRow | undefined;
  return row ?? null;
}

export function listVisibleNotes(db: Db, offeringId: number): NoteRow[] {
  return db
    .prepare(`SELECT ${COLUMNS} FROM notes WHERE offering_id = ? AND visibility = 'visible'`)
    .all(offeringId) as NoteRow[];
}

export function toNoteViews(db: Db, viewer: Account, rows: NoteRow[]): NoteView[] {
  const personOf = peopleLookup(db);
  const viewerCanVote = can(viewer.role, "content:vote");
  const moderator = can(viewer.role, "moderation:act");
  const reported = openReportKeysOf(db, viewer.id);
  return rows.map((row) => {
    const author = personOf(row.student_id);
    const voters = votersOf(db, "note", row.note_id);
    const isOwn = row.student_id === viewer.id;
    return {
      id: row.note_id,
      weekNumber: row.week_number,
      title: row.title,
      description: row.description,
      authorName: author.name,
      authorProfileId: author.profileId,
      createdAt: row.upload_date ?? row.updated_at ?? "",
      fileName: row.file_name,
      sizeBytes: row.file_size,
      voteCount: voters.length,
      viewerHasVoted: voters.indexOf(viewer.id) !== -1,
      isOwn: isOwn,
      canVote: viewerCanVote && !isOwn,
      canReport: !moderator && !isOwn && can(viewer.role, "content:report"),
      reported: reported[contentKey("note", row.note_id)] === true,
      canHide: moderator,
    };
  });
}

/** One entry per teaching week of the offering, with its top note. */
export function weeklyOverview(
  db: Db,
  viewer: Account,
  offeringId: number,
  weekCount: number,
): WeekOverview[] {
  const notes = toNoteViews(db, viewer, listVisibleNotes(db, offeringId));
  const weeks: WeekOverview[] = [];
  for (let week = 1; week <= weekCount; week++) {
    const ranked = notes.filter((note) => note.weekNumber === week).sort(compareByVotes);
    weeks.push({
      weekNumber: week,
      submissionCount: ranked.length,
      topNote: ranked.length > 0 ? ranked[0] : null,
    });
  }
  return weeks;
}

/** Every visible note of one week, best-ranked first. */
export function weekNotes(
  db: Db,
  viewer: Account,
  offeringId: number,
  weekNumber: number,
): NoteView[] {
  const rows = listVisibleNotes(db, offeringId).filter((row) => row.week_number === weekNumber);
  return toNoteViews(db, viewer, rows).sort(compareByVotes);
}

export function createNote(
  db: Db,
  input: {
    studentId: number;
    offeringId: number;
    weekNumber: number;
    title: string;
    description: string | null;
    storageKey: string;
    fileName: string;
    sizeBytes: number;
  },
  now: Date,
): number {
  const at = now.toISOString();
  const result = db
    .prepare(
      `INSERT INTO notes (title, file_path, file_type, file_name, file_size, upload_date,
        student_id, offering_id, week_number, description, visibility, updated_at)
      VALUES (?, ?, 'application/pdf', ?, ?, ?, ?, ?, ?, ?, 'visible', ?)`,
    )
    .run(
      input.title,
      input.storageKey,
      input.fileName,
      input.sizeBytes,
      at,
      input.studentId,
      input.offeringId,
      input.weekNumber,
      input.description,
      at,
    );
  return Number(result.lastInsertRowid);
}

export function updateNoteDetails(db: Db, noteId: number, details: NoteDetails, now: Date): void {
  db.prepare("UPDATE notes SET title = ?, description = ?, updated_at = ? WHERE note_id = ?").run(
    details.title,
    details.description,
    now.toISOString(),
    noteId,
  );
}

export function markNoteRemoved(db: Db, noteId: number, now: Date): void {
  db.prepare("UPDATE notes SET visibility = 'removed', updated_at = ? WHERE note_id = ?").run(
    now.toISOString(),
    noteId,
  );
}

// ---------- Input checks ----------

export const NOTE_TITLE_MIN_LENGTH = 3;
export const NOTE_TITLE_MAX_LENGTH = 120;
export const NOTE_DESCRIPTION_MAX_LENGTH = 1000;

export type NoteDetails = { title: string; description: string | null };

/** Title and description, from the upload form or the edit form. */
export function checkNoteDetails(body: Record<string, unknown>): {
  values: NoteDetails;
  errors: FieldErrors;
} {
  const errors: FieldErrors = {};
  const title = cleanText(body.title, false);
  const description = cleanText(body.description, true);
  const titleProblem = checkText(title, {
    min: NOTE_TITLE_MIN_LENGTH,
    max: NOTE_TITLE_MAX_LENGTH,
    multiline: false,
    empty: "Give your notes a title.",
    what: "title",
  });
  const descriptionProblem = checkText(description, {
    min: 0,
    max: NOTE_DESCRIPTION_MAX_LENGTH,
    multiline: true,
    empty: "",
    what: "description",
  });
  if (titleProblem !== null) {
    errors.title = titleProblem;
  }
  if (descriptionProblem !== null) {
    errors.description = descriptionProblem;
  }
  return {
    values: { title: title, description: description === "" ? null : description },
    errors: errors,
  };
}

export type NewNoteValues = NoteDetails & {
  offeringId: number | null;
  weekNumber: number | null;
  uploadId: number | null;
};

/**
 * The upload form. Whether the semester, week and uploaded file exist is checked against the
 * database afterwards.
 */
export function checkNewNote(body: Record<string, unknown>): {
  values: NewNoteValues;
  errors: FieldErrors;
} {
  const details = checkNoteDetails(body);
  const errors = details.errors;
  const offeringId = toId(body.offeringId);
  const weekNumber = toId(body.weekNumber);
  const uploadId = toId(body.uploadId);
  if (offeringId === null || weekNumber === null) {
    errors.weekNumber = "Choose a week.";
  }
  if (uploadId === null) {
    errors.file = "Choose a PDF file to upload.";
  }
  if (body.confirmRights !== true) {
    errors.confirmRights = "Confirm that you're allowed to share this file.";
  }
  return {
    values: {
      title: details.values.title,
      description: details.values.description,
      offeringId: offeringId,
      weekNumber: weekNumber,
      uploadId: uploadId,
    },
    errors: errors,
  };
}
