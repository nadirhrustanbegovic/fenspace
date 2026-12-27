// Site search (D-40): courses, visible notes, questions and answers. Every word of the query
// must appear somewhere in a result, and accents don't matter, so "intro prog" finds
// "Introduction to Programming" and "hodzic" finds "Hodžić". The search runs in code over each
// table (D-44): the course covers indexOf() search, not SQL text search.

import type { Catalog } from "./catalog.ts";
import {
  courseTarget,
  loadVisibleContent,
  newestFirst,
  noteTarget,
  questionTarget,
  type ContentTarget,
} from "./content.ts";
import type { Db } from "./database.ts";
import { peopleLookup } from "./people.ts";
import { excerpt, foldText } from "./text.ts";
import { cleanText } from "./validation.ts";

export const SEARCH_MIN_LENGTH = 2;
export const SEARCH_MAX_LENGTH = 100;
/** Results per group (courses, notes, questions, answers). */
export const SEARCH_RESULTS_PER_GROUP = 20;
/** Further words are ignored, so one query can't turn into an enormous filter. */
export const SEARCH_MAX_WORDS = 6;
const EXCERPT_LENGTH = 160;

export type SearchResult = {
  id: number;
  title: string;
  /** Description, question details or answer text, shortened. */
  excerpt: string | null;
  /** "CSX101 · Week 3 · by Lena Sample" */
  context: string;
  target: ContentTarget;
};

export type SearchView = {
  query: string;
  /** False when the query is empty or too short. */
  searched: boolean;
  courses: SearchResult[];
  notes: SearchResult[];
  questions: SearchResult[];
  answers: SearchResult[];
};

/** The query as typed: one line, trimmed, at most SEARCH_MAX_LENGTH characters. */
export function cleanQuery(raw: unknown): string {
  return cleanText(raw, false).slice(0, SEARCH_MAX_LENGTH).trim();
}

/** The different words of the query, in lower case without accents. */
export function queryWords(query: string): string[] {
  const words: string[] = [];
  foldText(query)
    .split(" ")
    .forEach((word) => {
      if (word !== "" && words.indexOf(word) === -1 && words.length < SEARCH_MAX_WORDS) {
        words.push(word);
      }
    });
  return words;
}

export function matchesAllWords(text: string, words: string[]): boolean {
  const folded = foldText(text);
  for (let i = 0; i < words.length; i++) {
    if (folded.indexOf(words[i]) === -1) {
      return false;
    }
  }
  return true;
}

export function search(db: Db, catalog: Catalog, raw: unknown): SearchView {
  const query = cleanQuery(raw);
  const words = queryWords(query);
  if (query.length < SEARCH_MIN_LENGTH || words.length === 0) {
    return { query: query, searched: false, courses: [], notes: [], questions: [], answers: [] };
  }
  const content = loadVisibleContent(db, catalog);
  const personOf = peopleLookup(db);
  const codeOf = (courseId: number) => catalog.courseById[courseId].code;
  const by = (studentId: number) => `by ${personOf(studentId).name}`;
  const limit = SEARCH_RESULTS_PER_GROUP;

  const courses = catalog.courses
    .filter((course) => matchesAllWords(`${course.code} ${course.title}`, words))
    .slice(0, limit)
    .map((course) => ({
      id: course.id,
      title: `${course.code} ${course.title}`,
      excerpt: null,
      context: "Course",
      target: courseTarget(course.id),
    }));

  const notes = content.notes
    .filter((note) => matchesAllWords(`${note.title} ${note.description ?? ""}`, words))
    .sort(newestFirst)
    .slice(0, limit)
    .map((note) => ({
      id: note.id,
      title: note.title,
      excerpt: excerpt(note.description, EXCERPT_LENGTH),
      context: `${codeOf(note.courseId)} · Week ${note.weekNumber} · ${by(note.studentId)}`,
      target: noteTarget(note),
    }));

  const questions = content.questions
    .filter((question) => matchesAllWords(`${question.title} ${question.details ?? ""}`, words))
    .sort(newestFirst)
    .slice(0, limit)
    .map((question) => {
      // FAQ entries a moderator wrote carry no author, as on the FAQ page.
      const parts = [codeOf(question.courseId), question.kind === "faq" ? "FAQ" : "Discussion"];
      if (question.kind === "discussion" || question.promoted) {
        parts.push(by(question.studentId));
      }
      return {
        id: question.id,
        title: question.title,
        excerpt: excerpt(question.details, EXCERPT_LENGTH),
        context: parts.join(" · "),
        target: questionTarget(question.id),
      };
    });

  const answers = content.answers
    .filter((answer) => matchesAllWords(answer.body, words))
    .sort(newestFirst)
    .slice(0, limit)
    .map((answer) => {
      const question = content.questionById[answer.questionId];
      return {
        id: answer.id,
        title: question.title,
        excerpt: excerpt(answer.body, EXCERPT_LENGTH),
        context: `${codeOf(question.courseId)} · Answer ${by(answer.studentId)}`,
        target: questionTarget(question.id, answer.id),
      };
    });

  return {
    query: query,
    searched: true,
    courses: courses,
    notes: notes,
    questions: questions,
    answers: answers,
  };
}
