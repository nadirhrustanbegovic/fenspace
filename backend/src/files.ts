// Uploaded note files (D-15, D-48): PDF only, at most 20 MB, checked by their content and not
// just their name. Files live in a private folder (config.uploadsDir, git-ignored) under a
// random name, never the student's file name, and only reach students through
// GET /api/notes/:noteId/file.
//
// An upload happens in two steps. POST /api/uploads stores the PDF as a pending upload of one
// student; POST /api/notes then turns it into a note. Pending uploads nobody used expire.

import { randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { Db } from "./database.ts";

export const PDF_TYPE = "application/pdf";
export const MAX_NOTE_FILE_BYTES = 20 * 1024 * 1024;
export const MAX_NOTE_FILE_LABEL = "20 MB";
export const PENDING_UPLOAD_TTL_MINUTES = 60;

/** PDF files start with "%PDF-"; the format allows up to 1024 other bytes before it. */
export function looksLikePdf(bytes: Buffer): boolean {
  // latin1 turns every byte into exactly one character, so indexOf finds the byte pattern.
  return (
    bytes
      .subarray(0, 1024 + 5)
      .toString("latin1")
      .indexOf("%PDF-") !== -1
  );
}

/** Characters Windows doesn't allow in file names. */
const RESERVED_CHARACTERS = '<>:"|?*';

/**
 * The name shown next to a note and used for downloads: no folders, control characters or
 * reserved characters, at most 100 characters, always ending in ".pdf".
 */
export function cleanFileName(raw: unknown): string {
  const parts = (typeof raw === "string" ? raw : "").split(/[\\/]/);
  const characters = Array.from(parts[parts.length - 1]);
  let name = "";
  for (let i = 0; i < characters.length; i++) {
    const code = characters[i].charCodeAt(0);
    if (code >= 32 && code !== 127 && RESERVED_CHARACTERS.indexOf(characters[i]) === -1) {
      name += characters[i];
    }
  }
  name = name
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^\.+/, "")
    .replace(/\.pdf$/i, "")
    .trim();
  if (name === "") {
    name = "notes";
  }
  return Array.from(name).slice(0, 96).join("") + ".pdf";
}

/**
 * Content-Disposition header for a note's file. Browsers that read filename* get the real
 * name; older ones get a plain-letters copy.
 */
export function contentDisposition(fileName: string, download: boolean): string {
  const plain = fileName.replace(/[^A-Za-z0-9._ -]/g, "_");
  const encoded = encodeURIComponent(fileName).replace(/['()]/g, (character) => {
    return "%" + character.charCodeAt(0).toString(16).toUpperCase();
  });
  return `${download ? "attachment" : "inline"}; filename="${plain}"; filename*=UTF-8''${encoded}`;
}

/**
 * Where a file is stored, relative to the uploads folder. Random, so names can't be guessed
 * or collide. The pattern also accepts the UUID names the Next.js app used.
 */
const STORAGE_KEY_PATTERN = /^notes\/[0-9a-f-]{32,36}\.pdf$/;

export function newStorageKey(): string {
  return `notes/${randomBytes(16).toString("hex")}.pdf`;
}

/** The file's path on disk, or null for a key FENSpace didn't create (never a path outside). */
function pathOf(uploadsDir: string, key: string): string | null {
  return STORAGE_KEY_PATTERN.test(key) ? path.join(uploadsDir, key) : null;
}

export function saveFile(uploadsDir: string, key: string, bytes: Buffer): void {
  const file = pathOf(uploadsDir, key);
  if (file === null) {
    throw new Error(`Not a storage key: ${key}`);
  }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  // "wx": never overwrite an existing file.
  fs.writeFileSync(file, bytes, { flag: "wx" });
}

/** The file's bytes, or null when it doesn't exist (any more). */
export function readStoredFile(uploadsDir: string, key: string): Buffer | null {
  const file = pathOf(uploadsDir, key);
  if (file === null) {
    return null;
  }
  try {
    return fs.readFileSync(file);
  } catch (error) {
    return null;
  }
}

export function deleteStoredFile(uploadsDir: string, key: string): void {
  const file = pathOf(uploadsDir, key);
  if (file === null) {
    return;
  }
  try {
    fs.unlinkSync(file);
  } catch (error) {
    // Already gone: nothing to do.
  }
}

// ---------- Pending uploads ----------

export type PendingUpload = {
  id: number;
  studentId: number;
  storageKey: string;
  fileName: string;
  sizeBytes: number;
};

type PendingUploadRow = {
  upload_id: number;
  student_id: number;
  file_path: string;
  file_name: string;
  file_size: number;
  expires_at: string;
};

export function addPendingUpload(
  db: Db,
  input: { studentId: number; storageKey: string; fileName: string; sizeBytes: number },
  now: Date,
): PendingUpload {
  const expiresAt = new Date(now.getTime() + PENDING_UPLOAD_TTL_MINUTES * 60 * 1000);
  const result = db
    .prepare(
      `INSERT INTO pending_uploads (student_id, file_path, file_name, file_size, created_at,
        expires_at)
      VALUES (?, ?, ?, ?, ?, ?)`,
    )
    .run(
      input.studentId,
      input.storageKey,
      input.fileName,
      input.sizeBytes,
      now.toISOString(),
      expiresAt.toISOString(),
    );
  return {
    id: Number(result.lastInsertRowid),
    studentId: input.studentId,
    storageKey: input.storageKey,
    fileName: input.fileName,
    sizeBytes: input.sizeBytes,
  };
}

/** The student's own upload, if it exists and hasn't expired. Other students' uploads: null. */
export function findPendingUpload(
  db: Db,
  uploadId: number,
  studentId: number,
  now: Date,
): PendingUpload | null {
  const row = db
    .prepare(
      `SELECT upload_id, student_id, file_path, file_name, file_size, expires_at
      FROM pending_uploads WHERE upload_id = ?`,
    )
    .get(uploadId) as PendingUploadRow | undefined;
  if (!row || row.student_id !== studentId || row.expires_at <= now.toISOString()) {
    return null;
  }
  return {
    id: row.upload_id,
    studentId: row.student_id,
    storageKey: row.file_path,
    fileName: row.file_name,
    sizeBytes: row.file_size,
  };
}

/** Forgets the upload once a note owns its file. The file itself stays. */
export function forgetPendingUpload(db: Db, uploadId: number): void {
  db.prepare("DELETE FROM pending_uploads WHERE upload_id = ?").run(uploadId);
}

/** Deletes expired uploads and their files. Returns how many were removed. */
export function removeExpiredUploads(db: Db, uploadsDir: string, now: Date): number {
  const expired = db
    .prepare("SELECT upload_id, file_path FROM pending_uploads WHERE expires_at <= ?")
    .all(now.toISOString()) as { upload_id: number; file_path: string }[];
  expired.forEach((row) => {
    deleteStoredFile(uploadsDir, row.file_path);
    forgetPendingUpload(db, row.upload_id);
  });
  return expired.length;
}
