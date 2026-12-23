import { CircleCheck, FilePenLine } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AccessDenied } from "@/components/feedback/access-denied";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { BackLink } from "@/features/admin/back-link";
import { CreateOfferingForm, OfferingInstructorForm } from "@/features/admin/catalog-forms";
import { can } from "@/domain/permissions";
import { firstParam, type SearchParams } from "@/lib/search-params";
import { requireViewer } from "@/server/auth/session";
import { services } from "@/server/container";

export const metadata: Metadata = { title: "Manage course" };

type Params = Promise<{ courseId: string }>;

async function CourseAdmin({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  const viewer = await requireViewer();
  if (!can(viewer.role, "catalog:manage")) {
    return <AccessDenied description="This area is limited to administrators." />;
  }
  const { courseId } = await params;
  const saved = firstParam((await searchParams).saved) === "overview";
  const { catalogAdmin } = await services();
  const view = await catalogAdmin.getCourse(viewer, courseId);
  if (!view) notFound();

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title={
          <>
            <span className="text-primary-strong">{view.course.code}</span> {view.course.title}
          </>
        }
        description="Offerings, the professor of each, and the course overview students see on the Q&A tab."
        actions={
          <Button asChild variant="outline">
            <Link href={`/courses/${encodeURIComponent(view.course.id)}/notes`}>
              Open course page
            </Link>
          </Button>
        }
      />
      {saved ? (
        <p role="status" className="flex items-center gap-1.5 text-sm text-primary-strong">
          <CircleCheck className="size-4" aria-hidden />
          Overview saved.
        </p>
      ) : null}

      <section aria-labelledby="offerings-title" className="flex flex-col gap-3">
        <h2 id="offerings-title" className="text-lg font-semibold text-foreground">
          Offerings
        </h2>
        {view.offerings.length === 0 ? (
          <p className="text-sm text-muted-foreground">This course hasn&apos;t been offered yet.</p>
        ) : (
          <ul className="flex flex-col gap-4">
            {view.offerings.map((offering) => (
              <li
                key={offering.id}
                className="flex flex-col gap-4 rounded-xl border bg-card p-4 shadow-sm"
              >
                <h3 className="font-semibold text-foreground">{offering.periodLabel}</h3>
                <OfferingInstructorForm
                  offeringId={offering.id}
                  periodLabel={offering.periodLabel}
                  instructorId={offering.instructorId}
                  instructors={view.instructors}
                />
                <div className="flex flex-wrap items-center gap-3 border-t pt-3">
                  <Button asChild variant="outline" size="sm">
                    <Link
                      href={`/admin/catalog/offerings/${encodeURIComponent(offering.id)}/overview`}
                    >
                      <FilePenLine data-icon="inline-start" aria-hidden />
                      {offering.hasOverview ? "Edit overview" : "Add overview"}
                      <span className="sr-only">, {offering.periodLabel}</span>
                    </Link>
                  </Button>
                  <span className="text-sm text-muted-foreground">
                    {offering.hasOverview ? "Shown on the Q&A tab." : "No overview yet."}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="add-offering-title" className="flex flex-col gap-3">
        <h2 id="add-offering-title" className="text-lg font-semibold text-foreground">
          Add an offering
        </h2>
        {view.availablePeriods.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            The course already has an offering in every semester.
          </p>
        ) : (
          <div className="rounded-xl border bg-card p-4 shadow-sm">
            <CreateOfferingForm
              courseId={view.course.id}
              periods={view.availablePeriods}
              instructors={view.instructors}
            />
          </div>
        )}
      </section>
    </div>
  );
}

export default function CourseAdminPage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <BackLink href="/admin/catalog">Course catalog</BackLink>
      <Suspense fallback={<Skeleton className="h-64 w-full rounded-xl" />}>
        <CourseAdmin params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
