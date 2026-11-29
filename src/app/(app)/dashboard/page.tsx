import {
  Activity,
  ArrowRight,
  BookMarked,
  MessagesSquare,
  NotebookText,
  type LucideIcon,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ComingSoon } from "@/components/feedback/coming-soon";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { firstName } from "@/domain/identity";
import { requireViewer } from "@/server/auth/session";

export const metadata: Metadata = { title: "Dashboard" };

async function Greeting() {
  const viewer = await requireViewer();
  return (
    <PageHeader
      title={`Welcome, ${firstName(viewer.displayName)}`}
      description="Find notes for this week, check what other students say about a course, or ask a question."
    />
  );
}

function GreetingFallback() {
  return (
    <div className="flex flex-col gap-2" aria-hidden="true">
      <Skeleton className="h-9 w-64" />
      <Skeleton className="h-5 w-full max-w-lg" />
    </div>
  );
}

function EntryCard({
  href,
  icon: Icon,
  title,
  description,
  cta,
}: {
  href: "/notes" | "/qa";
  icon: LucideIcon;
  title: string;
  description: string;
  cta: string;
}) {
  return (
    <Link href={href} className="group rounded-xl focus-visible:outline-offset-4">
      <Card className="h-full transition-shadow group-hover:shadow-md">
        <CardHeader className="gap-3">
          <span className="flex size-10 items-center justify-center rounded-lg bg-accent text-brand-navy">
            <Icon className="size-5" aria-hidden />
          </span>
          <CardTitle className="text-lg font-semibold text-brand-navy">{title}</CardTitle>
          <CardDescription>{description}</CardDescription>
        </CardHeader>
        <CardContent className="mt-auto">
          <span className="inline-flex items-center gap-1 text-sm font-medium text-primary">
            {cta}
            <ArrowRight
              className="size-4 transition-transform group-hover:translate-x-0.5"
              aria-hidden
            />
          </span>
        </CardContent>
      </Card>
    </Link>
  );
}

export default function DashboardPage() {
  return (
    <div className="flex flex-col gap-8">
      <Suspense fallback={<GreetingFallback />}>
        <Greeting />
      </Suspense>

      <section aria-label="Start here" className="grid gap-4 sm:grid-cols-2">
        <EntryCard
          href="/notes"
          icon={NotebookText}
          title="Study Notes"
          description="Weekly notes for your courses, with the most useful ones on top."
          cta="Browse notes"
        />
        <EntryCard
          href="/qa"
          icon={MessagesSquare}
          title="Course Q&A"
          description="Course overviews, difficulty ratings, FAQs and open discussion."
          cta="Explore courses"
        />
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section aria-labelledby="followed-courses-title" className="flex flex-col gap-3">
          <h2 id="followed-courses-title" className="text-lg font-semibold text-foreground">
            Your courses
          </h2>
          <ComingSoon
            icon={BookMarked}
            title="You're not following any courses yet"
            description="Follow courses to see their newest notes and questions here. You can browse any course without following it."
            milestone="milestone 4"
            action={
              <Button asChild variant="outline">
                <Link href="/courses">Browse courses</Link>
              </Button>
            }
          />
        </section>
        <section aria-labelledby="recent-activity-title" className="flex flex-col gap-3">
          <h2 id="recent-activity-title" className="text-lg font-semibold text-foreground">
            Recent activity
          </h2>
          <ComingSoon
            icon={Activity}
            title="Nothing new yet"
            description="New notes, questions and answers in the courses you follow will appear here."
            milestone="milestone 4"
          />
        </section>
      </div>
    </div>
  );
}
