import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { CourseDirectory } from "@/features/courses/course-directory";
import { DirectorySkeleton } from "@/features/courses/course-skeleton";
import type { SearchParams } from "@/lib/search-params";

export const metadata: Metadata = { title: "My Courses" };

export default function CoursesPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title="Course directory"
        description="Search by course code or title. Following courses arrives in a later milestone."
      />
      <Suspense fallback={<DirectorySkeleton />}>
        <CourseDirectory mode="courses" searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
