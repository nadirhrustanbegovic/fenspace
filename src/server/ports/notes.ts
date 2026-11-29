import type { ContentVisibility, Note, StoredFile } from "@/domain/notes";
import type { UserId } from "@/domain/identity";

export interface NewNote {
  courseId: string;
  offeringId: string;
  weekId: string;
  authorId: UserId;
  title: string;
  description: string | null;
  file: StoredFile;
  createdAt: Date;
}

/**
 * Study note metadata. Expected to be app-owned (isolated schema or companion store),
 * linked to the catalog by stable offering/week IDs. File bytes live in FileStorage.
 */
export interface NoteRepository {
  getById(id: string): Promise<Note | null>;
  /** Visible notes only. */
  listVisibleByOffering(offeringId: string): Promise<Note[]>;
  /** Visible notes only. */
  listVisibleByWeek(weekId: string): Promise<Note[]>;
  /** Visible note counts per course; courses without notes are omitted. */
  countVisibleByCourse(courseIds: readonly string[]): Promise<Map<string, number>>;
  create(input: NewNote): Promise<Note>;
  updateDetails(
    id: string,
    details: { title: string; description: string | null; updatedAt: Date },
  ): Promise<Note | null>;
  setVisibility(id: string, visibility: ContentVisibility, updatedAt: Date): Promise<Note | null>;
}
