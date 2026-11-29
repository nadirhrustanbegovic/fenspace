import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { CourseDirectory } from "@/features/courses/course-directory";
import { DirectorySkeleton } from "@/features/courses/course-skeleton";
import type { SearchParams } from "@/lib/search-params";

export const metadata: Metadata = { title: "Course Q&A" };

export default function QaPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title="Course Q&A"
        description="Course overviews, difficulty ratings by instructor, curated FAQs and open discussion."
      />
      <Suspense fallback={<DirectorySkeleton />}>
        <CourseDirectory mode="qa" searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
