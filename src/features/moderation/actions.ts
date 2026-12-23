"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { isContentType } from "@/domain/moderation";
import type { ActionFormState } from "@/features/forms/form-state";
import { requireViewer } from "@/server/auth/session";
import { services } from "@/server/container";
import type { ModerationFailure } from "@/server/services/moderation-service";

/*
 * Report and moderation Server Actions. Target IDs arrive bound from the page but are still
 * untrusted: every action re-reads the session and the service re-checks permissions.
 */

function read(formData: FormData, keys: readonly string[]): Record<string, string> {
  return Object.fromEntries(
    keys.map((key) => {
      const value = formData.get(key);
      return [key, typeof value === "string" ? value : ""];
    }),
  );
}

function failure(error: ModerationFailure, values: Record<string, string>): ActionFormState {
  const message = (text: string): ActionFormState => ({
    status: "error",
    message: text,
    fieldErrors: {},
    values,
  });
  switch (error.kind) {
    case "validation":
      return {
        status: "error",
        message: "Please check the highlighted fields.",
        fieldErrors: error.fieldErrors,
        values,
      };
    case "rate_limited":
      return message(
        `You've sent a lot of reports. Try again in ${Math.ceil(error.retryAfterSeconds / 60)} minutes.`,
      );
    case "forbidden":
      return message("You don't have permission to do that.");
    case "own_content":
      return message("You can't report your own content. You can edit or remove it instead.");
    case "not_found":
      return message("This content is no longer available, or was already handled.");
  }
}

export async function reportAction(
  targetType: string,
  targetId: string,
  _previous: ActionFormState,
  formData: FormData,
): Promise<ActionFormState> {
  const viewer = await requireViewer();
  const values = read(formData, ["reason", "details"]);
  if (!isContentType(targetType)) return failure({ kind: "not_found" }, values);
  const { moderation } = await services();
  const result = await moderation.report(viewer, targetType, String(targetId), values);
  if (!result.ok) return failure(result.error, values);
  return {
    status: "success",
    message: result.value.alreadyReported
      ? "You've already reported this. A moderator will review it."
      : "Thanks. A moderator will review it.",
  };
}

const MODERATION_KINDS = ["hide", "restore", "dismiss", "lock", "unlock"] as const;
export type ModerationKind = (typeof MODERATION_KINDS)[number];

/**
 * Hide, restore, dismiss reports, lock or unlock. Hiding a question from its own page leads
 * to the moderation queue, because the page is no longer available.
 */
export async function moderateAction(
  kind: ModerationKind,
  targetType: string,
  targetId: string,
  from: "page" | "queue",
  _previous: ActionFormState,
  formData: FormData,
): Promise<ActionFormState> {
  const viewer = await requireViewer();
  const values = read(formData, ["note"]);
  if (!MODERATION_KINDS.includes(kind) || !isContentType(targetType)) {
    return failure({ kind: "not_found" }, values);
  }
  const { moderation } = await services();
  const id = String(targetId);
  const result =
    kind === "hide"
      ? await moderation.hide(viewer, targetType, id, values)
      : kind === "restore"
        ? await moderation.restore(viewer, targetType, id, values)
        : kind === "dismiss"
          ? await moderation.dismiss(viewer, targetType, id, values)
          : await moderation.setLocked(viewer, id, kind === "lock", values);
  if (!result.ok) return failure(result.error, values);
  if (kind === "hide" && targetType === "question" && from === "page") {
    redirect("/admin/moderation?tab=hidden");
  }
  refresh();
  return { status: "success" };
}
