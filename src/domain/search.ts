import { foldForSearch } from "./text";

export const SEARCH_MIN_LENGTH = 2;
export const SEARCH_MAX_LENGTH = 100;
/** Results per group (courses, notes, questions, answers). */
export const SEARCH_RESULTS_PER_GROUP = 20;
/** More words than this are ignored, so one query can't become an enormous filter. */
export const SEARCH_MAX_WORDS = 6;

/** The query as typed, without control characters, trimmed and cut to the maximum length. */
export function normalizeSearchQuery(value: unknown): string {
  if (typeof value !== "string") return "";
  return value
    .replace(/\p{Cc}/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, SEARCH_MAX_LENGTH);
}

/**
 * Lower-cased words without diacritics. Every word must appear somewhere in a result, so
 * "intro prog" finds "Introduction to Programming".
 */
export function searchWords(query: string): string[] {
  return [...new Set(foldForSearch(query).split(/\s+/).filter(Boolean))].slice(0, SEARCH_MAX_WORDS);
}

export function isSearchable(query: string): boolean {
  return query.length >= SEARCH_MIN_LENGTH && searchWords(query).length > 0;
}

export function matchesAllWords(text: string, words: readonly string[]): boolean {
  const haystack = foldForSearch(text);
  return words.every((word) => haystack.includes(word));
}
