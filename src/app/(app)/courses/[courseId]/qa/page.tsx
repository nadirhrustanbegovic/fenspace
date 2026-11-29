import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { can } from "@/domain/permissions";
import { parseDiscussionSort, parsePage, parseQaTab } from "@/domain/qa";
import { CourseHeader } from "@/features/courses/course-header";
import { CoursePageSkeleton } from "@/features/courses/course-skeleton";
import { DiscussionTab } from "@/features/qa/discussion-tab";
import { FaqTab } from "@/features/qa/faq-tab";
import { OverviewTab } from "@/features/qa/overview-tab";
import { QaTabs } from "@/features/qa/qa-tabs";
import { firstParam, type SearchParams } from "@/lib/search-params";
import { requireViewer } from "@/server/auth/session";
import { services } from "@/server/container";

export const metadata: Metadata = { title: "Course Q&A" };

type Params = Promise<{ courseId: string }>;

async function CourseQa({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  const viewer = await requireViewer();
  const [{ courseId }, query] = await Promise.all([params, searchParams]);
  const { courses, qa, ratings } = await services();
  const context = await courses.getCourseContext(viewer, courseId, firstParam(query.offering));
  if (!context) notFound();

  const tab = parseQaTab(firstParam(query.tab));
  const offeringId = context.selected?.id ?? null;
  let content: React.ReactNode;

  if (tab === "overview") {
    const [overview, difficulty] = await Promise.all([
      offeringId ? courses.getOverview(viewer, offeringId) : Promise.resolve(null),
      ratings.getDifficulty(viewer, context.course.id),
    ]);
    if (!difficulty) notFound();
    content = (
      <OverviewTab
        course={context.course}
        overview={overview}
        difficulty={difficulty}
        selectedOfferingId={offeringId}
        selectedLabel={context.selected?.label ?? null}
      />
    );
  } else if (tab === "faq") {
    const items = await qa.getFaq(viewer, context.course.id);
    if (!items) notFound();
    content = (
      <FaqTab
        items={items}
        courseId={context.course.id}
        canManage={can(viewer.role, "faq:manage")}
      />
    );
  } else {
    const sort = parseDiscussionSort(firstParam(query.sort));
    const discussion = await qa.listDiscussion(
      viewer,
      context.course.id,
      sort,
      parsePage(firstParam(query.page)),
    );
    if (!discussion) notFound();
    content = (
      <DiscussionTab
        discussion={discussion}
        sort={sort}
        courseId={context.course.id}
        offeringId={offeringId}
      />
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <CourseHeader context={context} section="qa" />
      <QaTabs courseId={context.course.id} offeringId={offeringId} current={tab} />
      {content}
    </div>
  );
}

export default function CourseQaPage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  return (
    <Suspense fallback={<CoursePageSkeleton cards={2} />}>
      <CourseQa params={params} searchParams={searchParams} />
    </Suspense>
  );
}
