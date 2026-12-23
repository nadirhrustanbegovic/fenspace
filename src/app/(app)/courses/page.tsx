import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { CourseDirectory } from "@/features/courses/course-directory";
import { DirectorySkeleton } from "@/features/courses/course-skeleton";
import type { SearchParams } from "@/lib/search-params";

export const metadata: Metadata = { title: "Courses" };

export default function CoursesPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title="Courses"
        description="Find a course to see its weekly study notes, difficulty ratings, FAQ and discussion."
      />
      <Suspense fallback={<DirectorySkeleton />}>
        <CourseDirectory searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
