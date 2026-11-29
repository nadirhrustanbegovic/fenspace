import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { CourseDirectory } from "@/features/courses/course-directory";
import { DirectorySkeleton } from "@/features/courses/course-skeleton";
import type { SearchParams } from "@/lib/search-params";

export const metadata: Metadata = { title: "Study Notes" };

export default function NotesPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title="Study Notes"
        description="Pick a course to see the most useful notes for every teaching week."
      />
      <Suspense fallback={<DirectorySkeleton />}>
        <CourseDirectory mode="notes" searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
