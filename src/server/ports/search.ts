import type { Note } from "@/domain/notes";
import type { Answer, Question } from "@/domain/qa";

/**
 * Text search over visible content. `words` are lower-case without diacritics, and every
 * word must appear (in the title or text). Results are newest first.
 */
export interface SearchRepository {
  searchNotes(words: readonly string[], limit: number): Promise<Note[]>;
  searchQuestions(words: readonly string[], limit: number): Promise<Question[]>;
  /** Visible answers of visible questions. */
  searchAnswers(words: readonly string[], limit: number): Promise<Answer[]>;
}
