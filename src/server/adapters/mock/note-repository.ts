import "server-only";
import { randomUUID } from "node:crypto";
import type { ContentVisibility, Note } from "@/domain/notes";
import type { NewNote, NoteRepository } from "@/server/ports";
import { clone, type MockStore } from "./store";

export class MockNoteRepository implements NoteRepository {
  constructor(private readonly store: MockStore) {}

  async getById(id: string): Promise<Note | null> {
    const note = this.store.notes.get(id);
    return note ? clone(note) : null;
  }

  async listVisibleByOffering(offeringId: string): Promise<Note[]> {
    return this.visible()
      .filter((note) => note.offeringId === offeringId)
      .map(clone);
  }

  async listVisibleByWeek(weekId: string): Promise<Note[]> {
    return this.visible()
      .filter((note) => note.weekId === weekId)
      .map(clone);
  }

  async countVisibleByCourse(courseIds: readonly string[]): Promise<Map<string, number>> {
    const wanted = new Set(courseIds);
    const counts = new Map<string, number>();
    for (const note of this.visible()) {
      if (wanted.has(note.courseId))
        counts.set(note.courseId, (counts.get(note.courseId) ?? 0) + 1);
    }
    return counts;
  }

  async create(input: NewNote): Promise<Note> {
    const note: Note = {
      ...clone(input),
      id: `note_${randomUUID()}`,
      visibility: "visible",
      updatedAt: input.createdAt,
    };
    this.store.notes.set(note.id, note);
    return clone(note);
  }

  async updateDetails(
    id: string,
    details: { title: string; description: string | null; updatedAt: Date },
  ): Promise<Note | null> {
    const note = this.store.notes.get(id);
    if (!note) return null;
    Object.assign(note, details);
    return clone(note);
  }

  async setVisibility(
    id: string,
    visibility: ContentVisibility,
    updatedAt: Date,
  ): Promise<Note | null> {
    const note = this.store.notes.get(id);
    if (!note) return null;
    note.visibility = visibility;
    note.updatedAt = updatedAt;
    return clone(note);
  }

  private visible(): Note[] {
    return [...this.store.notes.values()].filter((note) => note.visibility === "visible");
  }
}
