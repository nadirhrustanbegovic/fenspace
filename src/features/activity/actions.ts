"use server";

import { requireViewer } from "@/server/auth/session";
import { services } from "@/server/container";

/** Marks Home's activity as seen up to when the page was rendered (never later than now). */
export async function markActivitySeenAction(renderedAt: unknown): Promise<void> {
  if (typeof renderedAt !== "string" || renderedAt.length > 40) return;
  const viewer = await requireViewer();
  const { activity } = await services();
  await activity.markSeen(viewer, new Date(renderedAt));
}
