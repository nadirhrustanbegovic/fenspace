import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { FormSkeleton } from "@/components/forms/form-skeleton";
import { Card, CardContent } from "@/components/ui/card";
import { askQuestionAction } from "@/features/qa/actions";
import { AskQuestionForm } from "@/features/qa/ask-question-form";
import { qaHref } from "@/features/qa/links";
import { firstParam, type SearchParams } from "@/lib/search-params";
import { requireViewer } from "@/server/auth/session";
import { services } from "@/server/container";

export const metadata: Metadata = { title: "Ask a question" };

type Params = Promise<{ courseId: string }>;

async function AskSection({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  const viewer = await requireViewer();
  const [{ courseId }, query] = await Promise.all([params, searchParams]);
  const { courses } = await services();
  const context = await courses.getCourseContext(viewer, courseId, firstParam(query.offering));
  if (!context) notFound();
  const cancelHref = qaHref(context.course.id, {
    offeringId: context.selected?.id,
    tab: "discussion",
  });

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <nav aria-label="Breadcrumb" className="text-sm text-muted-foreground">
          <Link
            href={cancelHref}
            className="underline-offset-4 hover:text-foreground hover:underline"
          >
            {context.course.code} · Discussion
          </Link>
        </nav>
        <h1 className="text-2xl font-semibold tracking-tight text-brand-navy sm:text-3xl">
          Ask a question
        </h1>
        <p className="text-muted-foreground">
          About {context.course.code} {context.course.title}. Check the FAQ first: your question may
          already be answered.
        </p>
      </div>
      <Card>
        <CardContent className="py-2">
          <AskQuestionForm
            action={askQuestionAction.bind(null, context.course.id)}
            semesters={context.offerings.map((offering) => ({
              id: offering.id,
              label: offering.label,
            }))}
            defaultSemesterId={context.selected?.id ?? null}
            cancelHref={cancelHref}
          />
        </CardContent>
      </Card>
    </div>
  );
}

export default function AskPage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  return (
    <div className="mx-auto w-full max-w-2xl">
      <Suspense fallback={<FormSkeleton fields={3} />}>
        <AskSection params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
