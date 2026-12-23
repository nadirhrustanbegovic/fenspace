import * as z from "zod";
import type { UserId } from "./identity";
import type { ContentVisibility } from "./notes";
import { hasControlCharacters } from "./text";

/**
 * Course Q&A. FAQ entries and discussion questions share one entity: a moderator can
 * promote a discussion question into the FAQ by changing its kind, which keeps its author
 * and answers instead of duplicating content.
 */
export type QuestionKind = "faq" | "discussion";

export interface Question {
  id: string;
  courseId: string;
  /** Semester the question relates to, if the asker chose one. */
  offeringId: string | null;
  kind: QuestionKind;
  authorId: UserId;
  title: string;
  body: string | null;
  /** Chosen by the asker (discussion only). Distinct from the most-upvoted answer. */
  acceptedAnswerId: string | null;
  /** When the asker accepted the current answer. */
  acceptedAt: Date | null;
  /** Set by a moderator: no new answers or replies; reading and voting still work. */
  lockedAt: Date | null;
  lockedById: UserId | null;
  /** Set when a moderator moved a discussion question into the FAQ. */
  promotedAt: Date | null;
  promotedById: UserId | null;
  visibility: ContentVisibility;
  createdAt: Date;
  updatedAt: Date;
}

export interface Answer {
  id: string;
  questionId: string;
  authorId: UserId;
  body: string;
  /** Semester the advice is based on, so older advice is identifiable. */
  offeringId: string | null;
  visibility: ContentVisibility;
  createdAt: Date;
  updatedAt: Date;
}

/** Replies attach to answers only: one level deep keeps threads readable on phones. */
export interface Reply {
  id: string;
  answerId: string;
  authorId: UserId;
  body: string;
  visibility: ContentVisibility;
  createdAt: Date;
  updatedAt: Date;
}

export const QUESTION_TITLE_MIN_LENGTH = 10;
export const QUESTION_TITLE_MAX_LENGTH = 150;
export const QUESTION_BODY_MAX_LENGTH = 5000;
export const FAQ_BODY_MAX_LENGTH = 1000;
export const ANSWER_BODY_MIN_LENGTH = 10;
export const ANSWER_BODY_MAX_LENGTH = 5000;
export const REPLY_BODY_MIN_LENGTH = 2;
export const REPLY_BODY_MAX_LENGTH = 2000;

const titleSchema = z
  .string({ error: "Write your question." })
  .trim()
  .min(QUESTION_TITLE_MIN_LENGTH, {
    error: `Use at least ${QUESTION_TITLE_MIN_LENGTH} characters so others understand the question.`,
  })
  .max(QUESTION_TITLE_MAX_LENGTH, { error: `Use at most ${QUESTION_TITLE_MAX_LENGTH} characters.` })
  .refine((value) => !hasControlCharacters(value, false), {
    error: "The title contains characters that aren't allowed.",
  })
  .transform((value) => value.replace(/\s+/g, " "));

function optionalText(max: number) {
  return z
    .string()
    .trim()
    .max(max, { error: `Use at most ${max} characters.` })
    .refine((value) => !hasControlCharacters(value, true), {
      error: "The text contains characters that aren't allowed.",
    })
    .transform((value) => (value === "" ? null : value));
}

function requiredText(min: number, max: number, emptyMessage: string) {
  return z
    .string({ error: emptyMessage })
    .trim()
    .min(1, { error: emptyMessage })
    .min(min, { error: `Use at least ${min} characters.` })
    .max(max, { error: `Use at most ${max} characters.` })
    .refine((value) => !hasControlCharacters(value, true), {
      error: "The text contains characters that aren't allowed.",
    });
}

const optionalOfferingId = z
  .string()
  .trim()
  .max(120)
  .transform((value) => (value === "" ? null : value));

export const askQuestionSchema = z.object({
  title: titleSchema,
  body: optionalText(QUESTION_BODY_MAX_LENGTH),
  offeringId: optionalOfferingId,
});

export const editQuestionSchema = z.object({
  title: titleSchema,
  body: optionalText(QUESTION_BODY_MAX_LENGTH),
});

export const faqQuestionSchema = z.object({
  title: titleSchema,
  body: optionalText(FAQ_BODY_MAX_LENGTH),
});

export const answerSchema = z.object({
  body: requiredText(ANSWER_BODY_MIN_LENGTH, ANSWER_BODY_MAX_LENGTH, "Write your answer."),
  offeringId: optionalOfferingId,
});

export const editAnswerSchema = z.object({
  body: requiredText(ANSWER_BODY_MIN_LENGTH, ANSWER_BODY_MAX_LENGTH, "Write your answer."),
});

export const replySchema = z.object({
  body: requiredText(REPLY_BODY_MIN_LENGTH, REPLY_BODY_MAX_LENGTH, "Write a reply."),
});

export const QA_TABS = ["overview", "faq", "discussion"] as const;
export type QaTab = (typeof QA_TABS)[number];

export function parseQaTab(value: unknown): QaTab {
  return QA_TABS.find((tab) => tab === value) ?? "overview";
}

export const DISCUSSION_SORTS = ["latest", "popular", "unanswered"] as const;
export type DiscussionSort = (typeof DISCUSSION_SORTS)[number];

export function parseDiscussionSort(value: unknown): DiscussionSort {
  return DISCUSSION_SORTS.find((sort) => sort === value) ?? "latest";
}

export const DISCUSSION_PAGE_SIZE = 10;

export function parsePage(value: unknown): number {
  const page = typeof value === "string" && /^\d{1,4}$/.test(value) ? Number(value) : 1;
  return Math.max(1, page);
}
