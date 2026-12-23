"use server";

import { refresh } from "next/cache";
import { requireViewer } from "@/server/auth/session";
import { services } from "@/server/container";

export type FollowActionResult = { ok: true; following: boolean } | { ok: false; message: string };

/** Sets (not toggles) whether the viewer follows a course, so retries are harmless. */
export async function setFollowAction(courseId: unknown, on: unknown): Promise<FollowActionResult> {
  if (typeof courseId !== "string" || typeof on !== "boolean") {
    return { ok: false, message: "Invalid request." };
  }
  const viewer = await requireViewer();
  const { courses } = await services();
  const result = await courses.setFollow(viewer, courseId, on);
  if (!result.ok) return { ok: false, message: "This course is no longer available." };
  refresh();
  return { ok: true, following: result.value.following };
}
