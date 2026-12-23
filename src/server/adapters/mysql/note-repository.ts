import "server-only";
import path from "node:path";
import { NOTE_FILE_CONTENT_TYPE } from "@/domain/files";
import type { ContentVisibility, Note } from "@/domain/notes";
import type { NewNote, NoteRepository } from "@/server/ports";
import type { Db } from "./db";
import { fromDbId, parseWeekId, toDbId, toDbIds, weekId } from "./mapping";

export interface NoteRow {
  note_id: number;
  title: string;
  file_path: string;
  file_name: string;
  file_size: number;
  upload_date: Date | null;
  updated_at: Date | null;
  student_id: number;
  offering_id: number;
  week_number: number;
  description: string | null;
  visibility: ContentVisibility;
  course_id: number;
}

export const SELECT_NOTES =
  "SELECT n.note_id, n.title, n.file_path, n.file_name, n.file_size, n.upload_date, n.updated_at, " +
  "n.student_id, n.offering_id, n.week_number, n.description, n.visibility, o.course_id " +
  "FROM notes AS n JOIN course_offerings AS o ON o.offering_id = n.offering_id " +
  "WHERE o.course_id IS NOT NULL";

/**
 * Notes are rows of `notes`. `file_path` holds the private storage key and `file_type` the
 * MIME type; the bytes live in file storage. The course comes from the note's offering.
 */
export class MysqlNoteRepository implements NoteRepository {
  constructor(private readonly db: Db) {}

  async getById(id: string): Promise<Note | null> {
    const noteId = toDbId(id);
    if (noteId === null) return null;
    const [row] = await this.db.select<NoteRow>(`${SELECT_NOTES} AND n.note_id = ?`, [noteId]);
    return row ? toNote(row) : null;
  }

  async listVisibleByOffering(offeringId: string): Promise<Note[]> {
    const id = toDbId(offeringId);
    if (id === null) return [];
    const rows = await this.db.select<NoteRow>(
      `${SELECT_NOTES} AND n.offering_id = ? AND n.visibility = 'visible' ORDER BY n.note_id`,
      [id],
    );
    return rows.map(toNote);
  }

  async listVisibleByWeek(id: string): Promise<Note[]> {
    const week = parseWeekId(id);
    if (!week) return [];
    const rows = await this.db.select<NoteRow>(
      `${SELECT_NOTES} AND n.offering_id = ? AND n.week_number = ? AND n.visibility = 'visible' ` +
        "ORDER BY n.note_id",
      [week.offeringId, week.weekNumber],
    );
    return rows.map(toNote);
  }

  async countVisibleByCourse(courseIds: readonly string[]): Promise<Map<string, number>> {
    const ids = toDbIds(courseIds);
    if (ids.length === 0) return new Map();
    const rows = await this.db.select<{ course_id: number; total: number }>(
      "SELECT o.course_id, COUNT(*) AS total FROM notes AS n " +
        "JOIN course_offerings AS o ON o.offering_id = n.offering_id " +
        "WHERE o.course_id IN (?) AND n.visibility = 'visible' GROUP BY o.course_id",
      [ids],
    );
    return new Map(rows.map((row) => [fromDbId(row.course_id), Number(row.total)]));
  }

  async create(input: NewNote): Promise<Note> {
    const offeringId = toDbId(input.offeringId);
    const studentId = toDbId(input.authorId);
    const week = parseWeekId(input.weekId);
    if (offeringId === null || studentId === null || !week || week.offeringId !== offeringId) {
      throw new Error("A note needs a valid offering, week and author.");
    }
    const result = await this.db.run(
      "INSERT INTO notes (title, file_path, file_type, file_name, file_size, upload_date, " +
        "updated_at, student_id, offering_id, week_number, description, visibility) " +
        "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'visible')",
      [
        input.title,
        input.file.storageKey,
        input.file.contentType,
        input.file.fileName,
        input.file.sizeBytes,
        input.createdAt,
        input.createdAt,
        studentId,
        offeringId,
        week.weekNumber,
        input.description,
      ],
    );
    const note = await this.getById(fromDbId(result.insertId));
    if (!note) throw new Error("The new note could not be read back.");
    return note;
  }

  async updateDetails(
    id: string,
    details: { title: string; description: string | null; updatedAt: Date },
  ): Promise<Note | null> {
    const noteId = toDbId(id);
    if (noteId === null) return null;
    await this.db.run(
      "UPDATE notes SET title = ?, description = ?, updated_at = ? WHERE note_id = ?",
      [details.title, details.description, details.updatedAt, noteId],
    );
    return this.getById(id);
  }

  async setVisibility(
    id: string,
    visibility: ContentVisibility,
    updatedAt: Date,
  ): Promise<Note | null> {
    const noteId = toDbId(id);
    if (noteId === null) return null;
    await this.db.run("UPDATE notes SET visibility = ?, updated_at = ? WHERE note_id = ?", [
      visibility,
      updatedAt,
      noteId,
    ]);
    return this.getById(id);
  }
}

export function toNote(row: NoteRow): Note {
  const offeringId = fromDbId(row.offering_id);
  const createdAt = row.upload_date ?? new Date(0);
  return {
    id: fromDbId(row.note_id),
    courseId: fromDbId(row.course_id),
    offeringId,
    weekId: weekId(offeringId, row.week_number),
    authorId: fromDbId(row.student_id),
    title: row.title,
    description: row.description,
    file: {
      storageKey: row.file_path,
      fileName: row.file_name || path.posix.basename(row.file_path),
      // Only PDFs can be uploaded (see domain/files.ts).
      contentType: NOTE_FILE_CONTENT_TYPE,
      sizeBytes: Number(row.file_size),
    },
    visibility: row.visibility,
    createdAt,
    updatedAt: row.updated_at ?? createdAt,
  };
}
