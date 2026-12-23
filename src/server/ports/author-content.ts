import type { UserId } from "@/domain/identity";
import type { Note } from "@/domain/notes";
import type { Answer, Question } from "@/domain/qa";

export interface AuthorContent {
  notes: Note[];
  questions: Question[];
  /** Answers to visible questions only. */
  answers: Answer[];
}

/** One student's contributions, for profiles. Newest first, at most `limit` of each kind. */
export interface AuthorContentRepository {
  /**
   * Visible content only, unless `includeHidden` (the author's own profile): then content a
   * moderator hid is included too. Content the author removed is never listed.
   */
  listByAuthor(
    authorId: UserId,
    options: { limit: number; includeHidden: boolean },
  ): Promise<AuthorContent>;
}
