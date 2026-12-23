import "server-only";
import type { UserId } from "@/domain/identity";
import type { ContentVisibility } from "@/domain/notes";
import type { AuthorContent, AuthorContentRepository } from "@/server/ports";
import { clone, type MockStore } from "./store";

const newestFirst = (a: { createdAt: Date; id: string }, b: { createdAt: Date; id: string }) =>
  b.createdAt.getTime() - a.createdAt.getTime() || b.id.localeCompare(a.id);

export class MockAuthorContentRepository implements AuthorContentRepository {
  constructor(private readonly store: MockStore) {}

  async listByAuthor(
    authorId: UserId,
    options: { limit: number; includeHidden: boolean },
  ): Promise<AuthorContent> {
    const shown = (visibility: ContentVisibility) =>
      visibility === "visible" || (options.includeHidden && visibility === "hidden");
    const pick = <
      T extends { authorId: string; visibility: ContentVisibility; createdAt: Date; id: string },
    >(
      items: Iterable<T>,
      extra: (item: T) => boolean = () => true,
    ) =>
      [...items]
        .filter((item) => item.authorId === authorId && shown(item.visibility) && extra(item))
        .sort(newestFirst)
        .slice(0, options.limit)
        .map(clone);

    return {
      notes: pick(this.store.notes.values()),
      questions: pick(this.store.questions.values()),
      answers: pick(
        this.store.answers.values(),
        (answer) => this.store.questions.get(answer.questionId)?.visibility === "visible",
      ),
    };
  }
}
