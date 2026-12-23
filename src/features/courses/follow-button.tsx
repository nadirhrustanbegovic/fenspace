"use client";

import { BookmarkCheck, BookmarkPlus } from "lucide-react";
import { useOptimistic, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { setFollowAction } from "./actions";

/**
 * Follow toggle for a course. Followed courses are the ones a student takes; they appear on
 * Home with their activity. The server sets the state; the page re-renders afterwards.
 */
export function FollowButton({
  courseId,
  courseName,
  following,
  size = "sm",
}: {
  courseId: string;
  /** e.g. "CSX 101 Introduction to Programming", for screen readers. */
  courseName: string;
  following: boolean;
  size?: "sm" | "default";
}) {
  const [optimistic, setOptimistic] = useOptimistic(following);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function toggle() {
    setError(null);
    startTransition(async () => {
      const next = !optimistic;
      setOptimistic(next);
      const result = await setFollowAction(courseId, next);
      if (!result.ok) setError(result.message);
    });
  }

  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <Button
        type="button"
        size={size}
        variant={optimistic ? "secondary" : "outline"}
        aria-pressed={optimistic}
        aria-label={`${optimistic ? "Following" : "Follow"} ${courseName}`}
        disabled={pending}
        onClick={toggle}
        className={cn(optimistic && "text-primary-strong")}
      >
        {optimistic ? (
          <BookmarkCheck data-icon="inline-start" aria-hidden />
        ) : (
          <BookmarkPlus data-icon="inline-start" aria-hidden />
        )}
        {optimistic ? "Following" : "Follow"}
      </Button>
      {error ? (
        <span role="alert" className="text-xs text-destructive">
          {error}
        </span>
      ) : null}
    </span>
  );
}
