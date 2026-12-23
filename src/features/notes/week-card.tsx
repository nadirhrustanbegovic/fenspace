import { ArrowRight, FileText, Upload } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { pluralize } from "@/lib/format";
import type { WeekOverview } from "@/server/services/notes-service";
import { NoteMeta } from "./note-meta";
import { VoteButton } from "@/features/voting/vote-button";

export function weekHref(courseId: string, offeringId: string, weekNumber: number): string {
  return `/courses/${encodeURIComponent(courseId)}/notes/${weekNumber}?offering=${encodeURIComponent(offeringId)}`;
}

export function uploadHref(courseId: string, offeringId: string, weekNumber?: number): string {
  const query = new URLSearchParams({ offering: offeringId });
  if (weekNumber) query.set("week", String(weekNumber));
  return `/courses/${encodeURIComponent(courseId)}/notes/upload?${query.toString()}`;
}

/** One teaching week: its top-voted note (or an empty state) and a link to every submission. */
export function WeekCard({
  week,
  courseId,
  offeringId,
}: {
  week: WeekOverview;
  courseId: string;
  offeringId: string;
}) {
  const headingId = `week-${offeringId}-${week.weekNumber}-title`;
  const top = week.topNote;

  return (
    <article
      aria-labelledby={headingId}
      className="flex h-full flex-col gap-3 rounded-xl border bg-card p-4 shadow-sm"
    >
      <header className="flex flex-col gap-0.5">
        <h2 id={headingId} className="font-semibold text-brand-ink">
          Week {week.weekNumber}
        </h2>
        <p className="text-sm text-muted-foreground">{week.topic ?? "Topic not listed"}</p>
      </header>

      {top ? (
        <div className="flex flex-col gap-2 rounded-lg border bg-background/60 p-3">
          <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            Top note
          </p>
          <a
            href={top.previewUrl}
            target="_blank"
            rel="noopener"
            className="flex gap-2 font-medium text-foreground underline-offset-4 hover:underline"
          >
            <FileText className="mt-0.5 size-4 shrink-0 text-primary-strong" aria-hidden />
            <span>
              {top.title}
              <span className="sr-only"> (opens the PDF in a new tab)</span>
            </span>
          </a>
          <NoteMeta note={top} />
          <div className="flex items-center justify-between gap-2">
            <VoteButton
              targetType="note"
              targetId={top.id}
              subject={`“${top.title}”`}
              voteCount={top.voteCount}
              voted={top.viewerHasVoted}
              canVote={top.canVote}
              isOwn={top.isOwn}
            />
          </div>
        </div>
      ) : (
        <div className="flex flex-col items-start gap-2 rounded-lg border border-dashed p-3 text-sm text-muted-foreground">
          <p>No notes for this week yet.</p>
          <Button asChild size="sm" variant="outline">
            <Link href={uploadHref(courseId, offeringId, week.weekNumber)}>
              <Upload data-icon="inline-start" aria-hidden />
              Upload notes
              <span className="sr-only"> for week {week.weekNumber}</span>
            </Link>
          </Button>
        </div>
      )}

      {week.submissionCount > 0 ? (
        <Link
          href={weekHref(courseId, offeringId, week.weekNumber)}
          className="mt-auto inline-flex items-center gap-1 text-sm font-medium text-primary-strong underline-offset-4 hover:underline"
        >
          View all {pluralize(week.submissionCount, "submission")}
          <span className="sr-only"> for week {week.weekNumber}</span>
          <ArrowRight className="size-4" aria-hidden />
        </Link>
      ) : null}
    </article>
  );
}
