"use server";

import { refresh } from "next/cache";
import type { ActionFormState, SimpleActionResult } from "@/features/forms/form-state";
import { requireViewer } from "@/server/auth/session";
import { services } from "@/server/container";

export async function updateNoteAction(
  noteId: string,
  _previous: ActionFormState,
  formData: FormData,
): Promise<ActionFormState> {
  const viewer = await requireViewer();
  const values = {
    title: String(formData.get("title") ?? ""),
    description: String(formData.get("description") ?? ""),
  };
  const { notes } = await services();
  const result = await notes.updateDetails(viewer, String(noteId), values);
  if (!result.ok) {
    const message =
      result.error.kind === "validation"
        ? "Please check the highlighted fields."
        : result.error.kind === "forbidden"
          ? "You can only edit your own notes."
          : "This note is no longer available.";
    return {
      status: "error",
      message,
      fieldErrors: result.error.kind === "validation" ? result.error.fieldErrors : {},
      values,
    };
  }
  refresh();
  return { status: "success" };
}

export async function removeNoteAction(noteId: unknown): Promise<SimpleActionResult> {
  if (typeof noteId !== "string") return { ok: false, message: "Invalid request." };
  const viewer = await requireViewer();
  const { notes } = await services();
  const result = await notes.remove(viewer, noteId);
  if (!result.ok) {
    return {
      ok: false,
      message:
        result.error === "forbidden"
          ? "You can only remove your own notes."
          : "This note is no longer available.",
    };
  }
  refresh();
  return { ok: true };
}
