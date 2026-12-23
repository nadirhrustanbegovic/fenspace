"use client";

import { ArrowBigUp } from "lucide-react";
import { useOptimistic, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { VoteTargetType } from "@/server/ports/votes";
import { setVoteAction } from "./actions";

function votesLabel(count: number) {
  return `${count} ${count === 1 ? "vote" : "votes"}`;
}

/**
 * Upvote toggle with an optimistic count, for notes, questions, answers and replies.
 * The server sets the vote state (it never trusts a count from the browser) and the page
 * re-renders with the new ranking afterwards.
 */
export function VoteButton({
  targetType,
  targetId,
  subject,
  voteCount,
  voted,
  canVote,
  isOwn,
}: {
  targetType: VoteTargetType;
  targetId: string;
  /** What is being voted on, for screen readers, e.g. `“Week 3 summary”` or `answer by Ana`. */
  subject: string;
  voteCount: number;
  voted: boolean;
  canVote: boolean;
  isOwn: boolean;
}) {
  const [optimistic, setOptimistic] = useOptimistic({ voteCount, voted });
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  if (!canVote) {
    return (
      <span
        className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-sm font-medium text-muted-foreground"
        title={isOwn ? "You can't vote for your own content" : undefined}
      >
        <ArrowBigUp className="size-4" aria-hidden />
        {voteCount}
        <span className="sr-only">
          {voteCount === 1 ? " vote" : " votes"}
          {isOwn ? " (yours)" : ""}
        </span>
      </span>
    );
  }

  function toggle() {
    setError(null);
    startTransition(async () => {
      const next = !optimistic.voted;
      setOptimistic({ voted: next, voteCount: optimistic.voteCount + (next ? 1 : -1) });
      const result = await setVoteAction(targetType, targetId, next);
      if (!result.ok) setError(result.message);
    });
  }

  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <Button
        type="button"
        size="sm"
        variant={optimistic.voted ? "secondary" : "outline"}
        aria-pressed={optimistic.voted}
        aria-label={`Upvote ${subject}, ${votesLabel(optimistic.voteCount)}`}
        disabled={pending}
        onClick={toggle}
        className={cn(optimistic.voted && "border-primary-strong/40 text-primary-strong")}
      >
        <ArrowBigUp className={cn("size-4", optimistic.voted && "fill-current")} aria-hidden />
        {optimistic.voteCount}
      </Button>
      {error ? (
        <span role="alert" className="text-xs text-destructive">
          {error}
        </span>
      ) : null}
    </span>
  );
}
