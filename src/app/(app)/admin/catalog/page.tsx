import { ChevronRight, Search } from "lucide-react";
import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { Suspense } from "react";
import { AccessDenied } from "@/components/feedback/access-denied";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import type { PeriodStatus } from "@/domain/catalog";
import { BackLink } from "@/features/admin/back-link";
import { PeriodForm } from "@/features/admin/catalog-forms";
import { firstParam, type SearchParams } from "@/lib/search-params";
import { requireViewer } from "@/server/auth/session";
import { services } from "@/server/container";

export const metadata: Metadata = { title: "Course catalog" };

const STATUS_LABELS: Record<PeriodStatus, string> = {
  current: "Current",
  upcoming: "Upcoming",
  past: "Past",
};

async function Periods() {
  const viewer = await requireViewer();
  const { catalogAdmin } = await services();
  const periods = await catalogAdmin.listPeriods(viewer);
  if (!periods) return <AccessDenied description="This area is limited to administrators." />;
  return (
    <ul className="flex flex-col gap-4" aria-label="Semesters">
      {periods.map((period) => (
        <li key={period.id} className="flex flex-col gap-4 rounded-xl border bg-card p-4 shadow-sm">
          <h3 className="flex flex-wrap items-center gap-2 font-semibold text-foreground">
            {period.label}
            <Badge variant={period.status === "current" ? "default" : "outline"}>
              {STATUS_LABELS[period.status]}
            </Badge>
          </h3>
          <PeriodForm period={period} />
        </li>
      ))}
    </ul>
  );
}

async function Courses({ searchParams }: { searchParams: SearchParams }) {
  const viewer = await requireViewer();
  const q = (firstParam((await searchParams).q) ?? "").trim().slice(0, 100);
  const { courses, catalogAdmin } = await services();
  if (!(await catalogAdmin.listPeriods(viewer))) return null;
  const entries = q.length >= 2 ? await courses.listDirectory(viewer, { search: q }) : [];

  return (
    <div className="flex flex-col gap-4">
      <Form
        action="/admin/catalog"
        role="search"
        className="grid gap-3 rounded-xl border bg-card p-4 shadow-sm sm:grid-cols-[1fr_auto] sm:items-end"
      >
        <Field>
          <FieldLabel htmlFor="catalog-course-search">Find a course</FieldLabel>
          <Input
            id="catalog-course-search"
            name="q"
            type="search"
            defaultValue={q}
            placeholder="Code or title, e.g. CSX 101"
            maxLength={100}
            className="h-10"
          />
        </Field>
        <Button type="submit" size="lg" className="h-10">
          <Search data-icon="inline-start" aria-hidden />
          Search
        </Button>
      </Form>
      {q.length < 2 ? (
        <p className="text-sm text-muted-foreground">
          Search for a course to manage its offerings, professors and overview.
        </p>
      ) : entries.length === 0 ? (
        <p className="text-sm text-muted-foreground">No courses match “{q}”.</p>
      ) : (
        <ul className="divide-y rounded-xl border bg-card shadow-sm" aria-label="Courses">
          {entries.slice(0, 30).map((course) => (
            <li key={course.id}>
              <Link
                href={`/admin/catalog/courses/${encodeURIComponent(course.id)}`}
                className="flex items-center justify-between gap-3 p-4 hover:bg-muted/50"
              >
                <span className="min-w-0">
                  <span className="font-semibold text-primary-strong">{course.code}</span>{" "}
                  <span className="text-foreground">{course.title}</span>
                </span>
                <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function CatalogAdminPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <BackLink href="/admin">Admin & moderation</BackLink>
      <PageHeader
        title="Course catalog"
        description="FENSpace's own catalog data: semesters, offerings, professors per offering and course overviews. Courses and professors come from the university database and can't be edited here."
      />
      <section aria-labelledby="semesters-title" className="flex flex-col gap-3">
        <h2 id="semesters-title" className="text-lg font-semibold text-foreground">
          Semesters
        </h2>
        <p className="text-sm text-muted-foreground">
          With fewer teaching weeks, notes in the dropped weeks are hidden, not deleted. They come
          back if the weeks are added again.
        </p>
        <Suspense fallback={<Skeleton className="h-48 w-full rounded-xl" />}>
          <Periods />
        </Suspense>
      </section>
      <section aria-labelledby="courses-title" className="flex flex-col gap-3">
        <h2 id="courses-title" className="text-lg font-semibold text-foreground">
          Courses
        </h2>
        <Suspense fallback={<Skeleton className="h-24 w-full rounded-xl" />}>
          <Courses searchParams={searchParams} />
        </Suspense>
      </section>
    </div>
  );
}
