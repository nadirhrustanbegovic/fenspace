import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { FormSkeleton } from "@/components/forms/form-skeleton";
import { Card, CardContent } from "@/components/ui/card";
import { courseSectionHref } from "@/features/courses/course-header";
import { UploadForm } from "@/features/notes/upload-form";
import { weekHref } from "@/features/notes/week-card";
import { firstParam, type SearchParams } from "@/lib/search-params";
import { requireViewer } from "@/server/auth/session";
import { services } from "@/server/container";

export const metadata: Metadata = { title: "Upload notes" };

type Params = Promise<{ courseId: string }>;

async function UploadSection({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  const viewer = await requireViewer();
  const [{ courseId }, query] = await Promise.all([params, searchParams]);
  const { courses, notes } = await services();
  const context = await courses.getCourseContext(viewer, courseId, firstParam(query.offering));
  if (!context?.selected) notFound();
  const offering = context.selected;
  const weeks = (await notes.getWeeklyOverview(viewer, offering.id)) ?? [];

  const requested = Number(firstParam(query.week));
  const defaultWeek = weeks.some((week) => week.weekNumber === requested) ? requested : undefined;
  const cancelHref = defaultWeek
    ? weekHref(context.course.id, offering.id, defaultWeek)
    : courseSectionHref(context.course.id, "notes", offering.id);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <nav aria-label="Breadcrumb" className="text-sm text-muted-foreground">
          <Link
            href={courseSectionHref(context.course.id, "notes", offering.id)}
            className="underline-offset-4 hover:text-foreground hover:underline"
          >
            {context.course.code} · {offering.label}
          </Link>
        </nav>
        <h1 className="text-2xl font-semibold tracking-tight text-brand-ink sm:text-3xl">
          Upload notes
        </h1>
        <p className="text-muted-foreground">
          Share notes for {context.course.code} {context.course.title}, {offering.label}. Other
          students can preview, download and upvote them.
        </p>
      </div>
      <Card>
        <CardContent className="py-2">
          <UploadForm
            offeringId={offering.id}
            weeks={weeks.map((week) => ({
              weekNumber: week.weekNumber,
              label: week.topic
                ? `Week ${week.weekNumber}: ${week.topic}`
                : `Week ${week.weekNumber}`,
            }))}
            defaultWeek={defaultWeek}
            cancelHref={cancelHref}
          />
        </CardContent>
      </Card>
      <p className="text-sm text-muted-foreground">
        Please follow the{" "}
        <Link
          href="/guidelines"
          className="font-medium text-primary-strong underline-offset-4 hover:underline"
        >
          community guidelines
        </Link>
        : share only your own notes or material you&apos;re allowed to share, and never answers to
        open assessments.
      </p>
    </div>
  );
}

export default function UploadPage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  return (
    <div className="mx-auto w-full max-w-2xl">
      <Suspense fallback={<FormSkeleton fields={4} />}>
        <UploadSection params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
