"use server";

import { refresh } from "next/cache";
import type { ActionFormState } from "@/features/forms/form-state";
import { requireViewer } from "@/server/auth/session";
import { services } from "@/server/container";

export async function updateProfileAction(
  _previous: ActionFormState,
  formData: FormData,
): Promise<ActionFormState> {
  const viewer = await requireViewer();
  const values = {
    programId: String(formData.get("programId") ?? ""),
    yearOfStudy: String(formData.get("yearOfStudy") ?? ""),
  };
  const { profiles } = await services();
  const result = await profiles.updateProfile(viewer, values);
  if (!result.ok) {
    return {
      status: "error",
      message:
        result.error.kind === "validation"
          ? "Please check the highlighted fields."
          : "Your account could not be found.",
      fieldErrors: result.error.kind === "validation" ? result.error.fieldErrors : {},
      values,
    };
  }
  refresh();
  return { status: "success", message: "Profile saved." };
}
