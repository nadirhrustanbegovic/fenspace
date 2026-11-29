import { CalendarX, Upload } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { EmptyState } from "@/components/feedback/empty-state";
import { Button } from "@/components/ui/button";
import { CourseHeader } from "@/features/courses/course-header";
import { CoursePageSkeleton } from "@/features/courses/course-skeleton";
import { uploadHref, WeekCard } from "@/features/notes/week-card";
import { firstParam, type SearchParams } from "@/lib/search-params";
import { requireViewer } from "@/server/auth/session";
import { services } from "@/server/container";

export const metadata: Metadata = { title: "Study Notes" };

type Params = Promise<{ courseId: string }>;

async function WeeklyNotes({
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
  if (!context) notFound();

  const selected = context.selected;
  if (!selected) {
    return (
      <div className="flex flex-col gap-8">
        <CourseHeader context={context} section="notes" />
        <EmptyState
          icon={CalendarX}
          title="No semesters listed for this course"
          description="Notes are organized by semester and week, so they'll appear once the course has a semester."
        />
      </div>
    );
  }

  const weeks = (await notes.getWeeklyOverview(viewer, selected.id)) ?? [];
  return (
    <div className="flex flex-col gap-8">
      <CourseHeader
        context={context}
        section="notes"
        actions={
          <Button asChild size="lg">
            <Link href={uploadHref(context.course.id, selected.id)}>
              <Upload data-icon="inline-start" aria-hidden />
              Upload notes
            </Link>
          </Button>
        }
      />
      <section aria-label={`Weekly notes, ${selected.label}`}>
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {weeks.map((week) => (
            <li key={week.weekNumber}>
              <WeekCard week={week} courseId={context.course.id} offeringId={selected.id} />
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

export default function CourseNotesPage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  return (
    <Suspense fallback={<CoursePageSkeleton />}>
      <WeeklyNotes params={params} searchParams={searchParams} />
    </Suspense>
  );
}
