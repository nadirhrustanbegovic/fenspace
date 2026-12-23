import "server-only";
import type { Note } from "@/domain/notes";
import type { Answer, Question } from "@/domain/qa";
import { matchesAllWords } from "@/domain/search";
import type { SearchRepository } from "@/server/ports";
import { clone, type MockStore } from "./store";

const newestFirst = (a: { createdAt: Date; id: string }, b: { createdAt: Date; id: string }) =>
  b.createdAt.getTime() - a.createdAt.getTime() || b.id.localeCompare(a.id);

export class MockSearchRepository implements SearchRepository {
  constructor(private readonly store: MockStore) {}

  async searchNotes(words: readonly string[], limit: number): Promise<Note[]> {
    return [...this.store.notes.values()]
      .filter(
        (note) =>
          note.visibility === "visible" &&
          matchesAllWords(`${note.title} ${note.description ?? ""}`, words),
      )
      .sort(newestFirst)
      .slice(0, limit)
      .map(clone);
  }

  async searchQuestions(words: readonly string[], limit: number): Promise<Question[]> {
    return [...this.store.questions.values()]
      .filter(
        (question) =>
          question.visibility === "visible" &&
          matchesAllWords(`${question.title} ${question.body ?? ""}`, words),
      )
      .sort(newestFirst)
      .slice(0, limit)
      .map(clone);
  }

  async searchAnswers(words: readonly string[], limit: number): Promise<Answer[]> {
    return [...this.store.answers.values()]
      .filter(
        (answer) =>
          answer.visibility === "visible" &&
          this.store.questions.get(answer.questionId)?.visibility === "visible" &&
          matchesAllWords(answer.body, words),
      )
      .sort(newestFirst)
      .slice(0, limit)
      .map(clone);
  }
}
