"use server";

import { refresh } from "next/cache";
import { requireViewer } from "@/server/auth/session";
import { services } from "@/server/container";
import { VOTE_TARGET_TYPES, type VoteTargetType } from "@/server/ports";

export type VoteActionResult =
  { ok: true; voteCount: number; voted: boolean } | { ok: false; message: string };

const MESSAGES: Record<string, string> = {
  not_found: "This is no longer available.",
  own_note: "You can't vote for your own content.",
  own_content: "You can't vote for your own content.",
  forbidden: "Your account can't vote.",
};

/**
 * Sets (not toggles) the viewer's upvote on a note, question, answer or reply, so retries
 * are harmless. The page re-renders afterwards so rankings reflect the new totals.
 */
export async function setVoteAction(
  targetType: unknown,
  targetId: unknown,
  on: unknown,
): Promise<VoteActionResult> {
  if (
    typeof targetId !== "string" ||
    typeof on !== "boolean" ||
    !VOTE_TARGET_TYPES.includes(targetType as VoteTargetType)
  ) {
    return { ok: false, message: "Invalid request." };
  }
  const type = targetType as VoteTargetType;
  const viewer = await requireViewer();
  const { notes, qa } = await services();
  const result =
    type === "note"
      ? await notes.setVote(viewer, targetId, on)
      : await qa.setVote(viewer, type, targetId, on);
  if (!result.ok) return { ok: false, message: MESSAGES[result.error] ?? "Voting failed." };
  refresh();
  return { ok: true, ...result.value };
}
