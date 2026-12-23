import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AccessDenied } from "@/components/feedback/access-denied";
import { PageHeader } from "@/components/layout/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { can } from "@/domain/permissions";
import { BackLink } from "@/features/admin/back-link";
import { OverviewForm } from "@/features/admin/overview-form";
import { formatDate } from "@/lib/format";
import { requireViewer } from "@/server/auth/session";
import { services } from "@/server/container";

export const metadata: Metadata = { title: "Course overview" };

type Params = Promise<{ offeringId: string }>;

async function OverviewEditor({ params }: { params: Params }) {
  const viewer = await requireViewer();
  if (!can(viewer.role, "catalog:manage")) {
    return <AccessDenied description="This area is limited to administrators." />;
  }
  const { offeringId } = await params;
  const { catalogAdmin } = await services();
  const view = await catalogAdmin.getOverview(viewer, offeringId);
  if (!view) notFound();
  const backHref = `/admin/catalog/courses/${encodeURIComponent(view.course.id)}`;

  return (
    <div className="flex flex-col gap-6">
      <BackLink href={backHref}>
        {view.course.code} {view.course.title}
      </BackLink>
      <PageHeader
        title={`Overview, ${view.periodLabel}`}
        description={
          <>
            {view.course.code} {view.course.title}. Students see this on the course&apos;s Q&A tab,
            with each section&apos;s source. Leave a section empty to leave it out.
            {view.updatedAt ? ` Last saved ${formatDate(view.updatedAt)}.` : null}
          </>
        }
      />
      <OverviewForm offeringId={view.offeringId} values={view.values} backHref={backHref} />
    </div>
  );
}

export default function OverviewEditPage({ params }: { params: Params }) {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
        <OverviewEditor params={params} />
      </Suspense>
    </div>
  );
}
