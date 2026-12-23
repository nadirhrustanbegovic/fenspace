import "server-only";
import type { Viewer } from "@/domain/identity";
import {
  isSearchable,
  matchesAllWords,
  normalizeSearchQuery,
  SEARCH_RESULTS_PER_GROUP,
  searchWords,
} from "@/domain/search";
import { excerpt } from "@/domain/text";
import { answerHref, courseNotesHref, questionPageHref } from "@/lib/hrefs";
import type {
  AccountRepository,
  CatalogRepository,
  QaRepository,
  SearchRepository,
} from "@/server/ports";
import { ContentLocator } from "./content-locator";

export interface SearchResultView {
  id: string;
  title: string;
  /** Description, question text or answer text, shortened. */
  excerpt: string | null;
  /** e.g. "CSX 101 · Week 3 · by Lena Sample". */
  context: string;
  href: string;
}

export interface SearchView {
  query: string;
  /** False when the query is empty or shorter than the minimum length. */
  searched: boolean;
  courses: SearchResultView[];
  notes: SearchResultView[];
  questions: SearchResultView[];
  answers: SearchResultView[];
}

export interface SearchServiceDeps {
  search: SearchRepository;
  catalog: CatalogRepository;
  qa: QaRepository;
  accounts: AccountRepository;
}

/** Site search (D-40): courses, notes, questions and answers. Visible content only. */
export class SearchService {
  constructor(private readonly deps: SearchServiceDeps) {}

  async search(_viewer: Viewer, rawQuery: unknown): Promise<SearchView> {
    const query = normalizeSearchQuery(rawQuery);
    const empty = { query, courses: [], notes: [], questions: [], answers: [] };
    if (!isSearchable(query)) return { ...empty, searched: false };
    const words = searchWords(query);
    const limit = SEARCH_RESULTS_PER_GROUP;

    const [allCourses, notes, questions, answers] = await Promise.all([
      this.deps.catalog.listCourses(),
      this.deps.search.searchNotes(words, limit),
      this.deps.search.searchQuestions(words, limit),
      this.deps.search.searchAnswers(words, limit),
    ]);
    const courses = allCourses
      .filter((course) => matchesAllWords(`${course.code} ${course.title}`, words))
      .slice(0, limit);

    const answerQuestions = new Map(
      (
        await Promise.all(
          [...new Set(answers.map((answer) => answer.questionId))].map((id) =>
            this.deps.qa.getQuestion(id),
          ),
        )
      ).flatMap((question) => (question ? [[question.id, question] as const] : [])),
    );
    const authors = new Map(
      (
        await this.deps.accounts.listByIds([
          ...new Set([...notes, ...questions, ...answers].map((item) => item.authorId)),
        ])
      ).map((account) => [account.id, account.displayName]),
    );
    const by = (authorId: string) => `by ${authors.get(authorId) ?? "a former student"}`;
    const locator = new ContentLocator(this.deps.catalog);

    return {
      query,
      searched: true,
      courses: courses.map((course) => ({
        id: course.id,
        title: `${course.code} ${course.title}`,
        excerpt: course.description ? excerpt(course.description, 140) : null,
        context: "Course",
        href: courseNotesHref(course.id),
      })),
      notes: await Promise.all(
        notes.map(async (note) => {
          const week = await locator.weekNumber(note);
          return {
            id: note.id,
            title: note.title,
            excerpt: note.description ? excerpt(note.description, 140) : null,
            context: [
              await locator.courseCode(note.courseId),
              week ? `Week ${week}` : null,
              by(note.authorId),
            ]
              .filter(Boolean)
              .join(" · "),
            href: await locator.noteHref(note),
          };
        }),
      ),
      questions: await Promise.all(
        questions.map(async (question) => ({
          id: question.id,
          title: question.title,
          excerpt: question.body ? excerpt(question.body, 140) : null,
          context: [
            await locator.courseCode(question.courseId),
            question.kind === "faq" ? "FAQ" : "Discussion",
            question.kind === "discussion" ? by(question.authorId) : null,
          ]
            .filter(Boolean)
            .join(" · "),
          href: questionPageHref(question.id),
        })),
      ),
      answers: (
        await Promise.all(
          answers.map(async (answer) => {
            const question = answerQuestions.get(answer.questionId);
            if (!question) return null;
            return {
              id: answer.id,
              title: question.title,
              excerpt: excerpt(answer.body, 160),
              context: `${await locator.courseCode(question.courseId)} · Answer ${by(answer.authorId)}`,
              href: answerHref(question.id, answer.id),
            };
          }),
        )
      ).flatMap((item) => (item ? [item] : [])),
    };
  }
}
