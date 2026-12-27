// Lengths the backend accepts for Q&A text (backend/src/qa.ts). The forms check them too, so
// students see a problem before sending; the server always checks again.

export const QUESTION_TITLE_MIN_LENGTH = 10;
export const QUESTION_TITLE_MAX_LENGTH = 150;
export const QUESTION_DETAILS_MAX_LENGTH = 5000;
export const FAQ_DETAILS_MAX_LENGTH = 1000;
export const ANSWER_MIN_LENGTH = 10;
export const ANSWER_MAX_LENGTH = 5000;
export const REPLY_MIN_LENGTH = 2;
export const REPLY_MAX_LENGTH = 2000;

/** The problem with a question title, or null; the same messages as the server's. */
export function titleProblem(title: string): string | null {
  const trimmed = title.trim();
  if (trimmed === "") {
    return "Write your question.";
  }
  if (trimmed.length < QUESTION_TITLE_MIN_LENGTH) {
    return `Use at least ${QUESTION_TITLE_MIN_LENGTH} characters so others understand the question.`;
  }
  return null;
}
