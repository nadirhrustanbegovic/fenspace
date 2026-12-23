import { ArrowLeft, CircleCheck, FileX, Upload } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { EmptyState } from "@/components/feedback/empty-state";
import { Alert, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { courseSectionHref, CourseHeader } from "@/features/courses/course-header";
import { CoursePageSkeleton } from "@/features/courses/course-skeleton";
import { NoteItem } from "@/features/notes/note-item";
import { uploadHref, weekHref } from "@/features/notes/week-card";
import { parseSortOrder, type SortOrder } from "@/domain/ranking";
import { pluralize } from "@/lib/format";
import { firstParam, type SearchParams } from "@/lib/search-params";
import { cn } from "@/lib/utils";
import { requireViewer } from "@/server/auth/session";
import { services } from "@/server/container";

export const metadata: Metadata = { title: "Week submissions" };

type Params = Promise<{ courseId: string; week: string }>;

async function WeekSubmissions({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  const viewer = await requireViewer();
  const [{ courseId, week: weekParam }, query] = await Promise.all([params, searchParams]);
  const weekNumber = /^\d{1,2}$/.test(weekParam) ? Number(weekParam) : NaN;
  if (!Number.isInteger(weekNumber)) notFound();

  const { courses, notes } = await services();
  const context = await courses.getCourseContext(viewer, courseId, firstParam(query.offering));
  if (!context?.selected) notFound();
  const offeringId = context.selected.id;
  const sort = parseSortOrder(firstParam(query.sort));
  const result = await notes.getWeekSubmissions(viewer, offeringId, weekNumber, sort);
  if (!result) notFound();

  const headingId = `week-${offeringId}-${weekNumber}-heading`;
  const sortLink = (order: SortOrder) =>
    `${weekHref(context.course.id, offeringId, weekNumber)}&sort=${order}`;

  return (
    <div className="flex flex-col gap-8">
      <CourseHeader context={context} section="notes" />

      <section aria-labelledby={headingId} className="flex flex-col gap-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex flex-col gap-1">
            <Link
              href={courseSectionHref(context.course.id, "notes", offeringId)}
              className="inline-flex items-center gap-1 text-sm font-medium text-primary-strong underline-offset-4 hover:underline"
            >
              <ArrowLeft className="size-4" aria-hidden />
              All weeks
            </Link>
            <h2 id={headingId} className="text-xl font-semibold text-brand-ink">
              Week {weekNumber}
              {result.week.topic ? `: ${result.week.topic}` : ""}
            </h2>
            <p className="text-sm text-muted-foreground">
              {pluralize(result.notes.length, "submission")}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {result.notes.length > 1 ? (
              <nav aria-label="Sort submissions">
                <ul className="inline-flex rounded-lg bg-muted p-1">
                  {(
                    [
                      ["top", "Most votes"],
                      ["new", "Newest"],
                    ] as const
                  ).map(([order, label]) => (
                    <li key={order}>
                      <Link
                        href={sortLink(order)}
                        aria-current={sort === order ? "true" : undefined}
                        scroll={false}
                        className={cn(
                          "inline-flex h-8 items-center rounded-md px-3 text-sm font-medium text-muted-foreground hover:text-foreground",
                          sort === order && "bg-card text-brand-ink shadow-sm",
                        )}
                      >
                        {label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </nav>
            ) : null}
            <Button asChild>
              <Link href={uploadHref(context.course.id, offeringId, weekNumber)}>
                <Upload data-icon="inline-start" aria-hidden />
                Upload to week {weekNumber}
              </Link>
            </Button>
          </div>
        </div>

        {firstParam(query.uploaded) === "1" ? (
          <Alert>
            <CircleCheck aria-hidden className="text-success" />
            <AlertTitle>Thanks! Your notes are now available to other students.</AlertTitle>
          </Alert>
        ) : null}

        {result.notes.length === 0 ? (
          <EmptyState
            icon={FileX}
            title="No notes for this week yet"
            description="Be the first to share notes for this week."
            action={
              <Button asChild>
                <Link href={uploadHref(context.course.id, offeringId, weekNumber)}>
                  Upload notes
                </Link>
              </Button>
            }
          />
        ) : (
          <ol className="flex flex-col gap-3">
            {result.notes.map((note, index) => (
              <li key={note.id}>
                <NoteItem note={note} rank={sort === "top" ? index + 1 : undefined} />
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}

export default function WeekPage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  return (
    <Suspense fallback={<CoursePageSkeleton cards={3} />}>
      <WeekSubmissions params={params} searchParams={searchParams} />
    </Suspense>
  );
}
