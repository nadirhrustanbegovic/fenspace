"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import type { ActionFormState, SimpleActionResult } from "@/features/forms/form-state";
import { requireViewer } from "@/server/auth/session";
import { services } from "@/server/container";
import type { QaFailure } from "@/server/services/qa-service";
import { qaHref, questionHref } from "./links";

/*
 * Q&A Server Actions. IDs arrive bound from the page, but they are still untrusted input:
 * every action re-reads the session and the service re-checks ownership and roles.
 */

function read(formData: FormData, keys: readonly string[]): Record<string, string> {
  return Object.fromEntries(
    keys.map((key) => {
      const value = formData.get(key);
      return [key, typeof value === "string" ? value : ""];
    }),
  );
}

function failureState(error: QaFailure, values: Record<string, string>): ActionFormState {
  switch (error.kind) {
    case "validation":
      return {
        status: "error",
        message: "Please check the highlighted fields.",
        fieldErrors: error.fieldErrors,
        values,
      };
    case "rate_limited":
      return {
        status: "error",
        message: `You're posting a lot right now. Try again in ${Math.ceil(error.retryAfterSeconds / 60)} minutes.`,
        fieldErrors: {},
        values,
      };
    case "forbidden":
      return {
        status: "error",
        message: "You don't have permission to do that.",
        fieldErrors: {},
        values,
      };
    case "not_found":
      return {
        status: "error",
        message: "This content is no longer available.",
        fieldErrors: {},
        values,
      };
    case "locked":
      return {
        status: "error",
        message: "A moderator locked this discussion, so it takes no new answers or replies.",
        fieldErrors: {},
        values,
      };
  }
}

function simpleFailure(error: QaFailure): SimpleActionResult {
  return {
    ok: false,
    message:
      error.kind === "forbidden"
        ? "You don't have permission to do that."
        : error.kind === "locked"
          ? "A moderator locked this discussion."
          : "This content is no longer available.",
  };
}

export async function askQuestionAction(
  courseId: string,
  _previous: ActionFormState,
  formData: FormData,
): Promise<ActionFormState> {
  const viewer = await requireViewer();
  const values = read(formData, ["title", "body", "offeringId"]);
  const { qa } = await services();
  const result = await qa.askQuestion(viewer, String(courseId), values);
  if (!result.ok) return failureState(result.error, values);
  redirect(questionHref(result.value.questionId));
}

export async function createFaqAction(
  courseId: string,
  _previous: ActionFormState,
  formData: FormData,
): Promise<ActionFormState> {
  const viewer = await requireViewer();
  const values = read(formData, ["title", "body"]);
  const { qa } = await services();
  const result = await qa.createFaq(viewer, String(courseId), values);
  if (!result.ok) return failureState(result.error, values);
  refresh();
  return { status: "success", message: "FAQ question added." };
}

export async function editQuestionAction(
  questionId: string,
  _previous: ActionFormState,
  formData: FormData,
): Promise<ActionFormState> {
  const viewer = await requireViewer();
  const values = read(formData, ["title", "body"]);
  const { qa } = await services();
  const result = await qa.updateQuestion(viewer, String(questionId), values);
  if (!result.ok) return failureState(result.error, values);
  refresh();
  return { status: "success" };
}

export async function removeQuestionAction(questionId: string): Promise<SimpleActionResult> {
  const viewer = await requireViewer();
  const { qa } = await services();
  const result = await qa.removeQuestion(viewer, String(questionId));
  if (!result.ok) return simpleFailure(result.error);
  redirect(qaHref(result.value.courseId, { tab: "discussion" }));
}

export async function promoteToFaqAction(questionId: string): Promise<void> {
  const viewer = await requireViewer();
  const { qa } = await services();
  await qa.promoteToFaq(viewer, String(questionId));
  refresh();
}

export async function acceptAnswerAction(
  questionId: string,
  answerId: string | null,
): Promise<void> {
  const viewer = await requireViewer();
  const { qa } = await services();
  await qa.setAcceptedAnswer(
    viewer,
    String(questionId),
    answerId === null ? null : String(answerId),
  );
  refresh();
}

export async function answerAction(
  questionId: string,
  _previous: ActionFormState,
  formData: FormData,
): Promise<ActionFormState> {
  const viewer = await requireViewer();
  const values = read(formData, ["body", "offeringId"]);
  const { qa } = await services();
  const result = await qa.answer(viewer, String(questionId), values);
  if (!result.ok) return failureState(result.error, values);
  refresh();
  return { status: "success", message: "Thanks! Your answer was posted." };
}

export async function editAnswerAction(
  answerId: string,
  _previous: ActionFormState,
  formData: FormData,
): Promise<ActionFormState> {
  const viewer = await requireViewer();
  const values = read(formData, ["body"]);
  const { qa } = await services();
  const result = await qa.updateAnswer(viewer, String(answerId), values);
  if (!result.ok) return failureState(result.error, values);
  refresh();
  return { status: "success" };
}

export async function removeAnswerAction(answerId: string): Promise<SimpleActionResult> {
  const viewer = await requireViewer();
  const { qa } = await services();
  const result = await qa.removeAnswer(viewer, String(answerId));
  if (!result.ok) return simpleFailure(result.error);
  refresh();
  return { ok: true };
}

export async function replyAction(
  answerId: string,
  _previous: ActionFormState,
  formData: FormData,
): Promise<ActionFormState> {
  const viewer = await requireViewer();
  const values = read(formData, ["body"]);
  const { qa } = await services();
  const result = await qa.reply(viewer, String(answerId), values);
  if (!result.ok) return failureState(result.error, values);
  refresh();
  return { status: "success" };
}

export async function editReplyAction(
  replyId: string,
  _previous: ActionFormState,
  formData: FormData,
): Promise<ActionFormState> {
  const viewer = await requireViewer();
  const values = read(formData, ["body"]);
  const { qa } = await services();
  const result = await qa.updateReply(viewer, String(replyId), values);
  if (!result.ok) return failureState(result.error, values);
  refresh();
  return { status: "success" };
}

export async function removeReplyAction(replyId: string): Promise<SimpleActionResult> {
  const viewer = await requireViewer();
  const { qa } = await services();
  const result = await qa.removeReply(viewer, String(replyId));
  if (!result.ok) return simpleFailure(result.error);
  refresh();
  return { ok: true };
}

export async function rateDifficultyAction(
  offeringId: string,
  _previous: ActionFormState,
  formData: FormData,
): Promise<ActionFormState> {
  const viewer = await requireViewer();
  const values = read(formData, ["instructorId", "score"]);
  const { ratings } = await services();
  const result = await ratings.rate(viewer, String(offeringId), values);
  if (!result.ok) {
    const error = result.error;
    if (error.kind === "validation") {
      return { status: "error", message: null, fieldErrors: error.fieldErrors, values };
    }
    const message =
      error.kind === "not_started"
        ? "You can rate a semester once it has started."
        : error.kind === "forbidden"
          ? "Your account can't submit ratings."
          : "This semester is no longer available.";
    return { status: "error", message, fieldErrors: {}, values };
  }
  refresh();
  return { status: "success", message: "Thanks! Your rating was saved." };
}
