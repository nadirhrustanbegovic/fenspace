import { Activity, BookMarked, Inbox } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { EmptyState } from "@/components/feedback/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { firstName } from "@/domain/identity";
import { ActivityList } from "@/features/activity/activity-list";
import { MarkActivitySeen } from "@/features/activity/mark-seen";
import { YourCourses } from "@/features/courses/your-courses";
import { pluralize } from "@/lib/format";
import { requireViewer } from "@/server/auth/session";
import { services } from "@/server/container";

export const metadata: Metadata = { title: "Home" };

async function Greeting() {
  const viewer = await requireViewer();
  return (
    <PageHeader
      title={`Welcome, ${firstName(viewer.displayName)}`}
      description="Your courses and what's new in them: notes, questions and answers from other students."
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

/** The courses the student follows: the ones they're taking (D-40). */
async function YourCoursesSection() {
  const viewer = await requireViewer();
  const { courses } = await services();
  const { programId, courses: entries } = await courses.listViewerCourses(viewer);

  if (entries.length === 0) {
    return (
      <EmptyState
        icon={BookMarked}
        title="Follow the courses you're taking"
        description="They'll show up here with their notes, Q&A and activity. You can follow a course from Courses or from the course page."
        action={
          <Button asChild>
            <Link href={`/courses?program=${encodeURIComponent(programId)}`}>
              Find your courses
            </Link>
          </Button>
        }
      />
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted-foreground">
        {pluralize(entries.length, "course")} you follow ·{" "}
        <Link
          href="/courses"
          className="font-medium text-primary-strong underline-offset-4 hover:underline"
        >
          Follow more
        </Link>
      </p>
      <YourCourses courses={entries} />
    </div>
  );
}

function ListFallback() {
  return (
    <div className="flex flex-col gap-3" aria-hidden="true">
      <Skeleton className="h-5 w-56" />
      <Skeleton className="h-48 w-full rounded-xl" />
    </div>
  );
}

async function ActivitySections() {
  const viewer = await requireViewer();
  const { activity } = await services();
  const home = await activity.getHomeActivity(viewer);

  return (
    <>
      <section aria-labelledby="for-you-title" className="flex flex-col gap-3">
        <h2 id="for-you-title" className="text-lg font-semibold text-foreground">
          For you
        </h2>
        {home.forYou.length > 0 ? (
          <ActivityList items={home.forYou} label="Activity on your posts" />
        ) : (
          <EmptyState
            icon={Inbox}
            title="Nothing for you yet"
            description="Answers to your questions, replies to your answers and accepted answers show up here."
          />
        )}
      </section>

      <section aria-labelledby="recent-activity-title" className="flex flex-col gap-3">
        <h2 id="recent-activity-title" className="text-lg font-semibold text-foreground">
          Recent activity
        </h2>
        {home.recent.length > 0 ? (
          <ActivityList items={home.recent} label="Recent activity in your courses" />
        ) : (
          <EmptyState
            icon={Activity}
            title="Nothing new yet"
            description={
              home.followsCourses
                ? "New notes, questions and answers in the courses you follow will appear here."
                : "Follow your courses to see their new notes, questions and answers here."
            }
          />
        )}
      </section>
      <MarkActivitySeen renderedAt={home.computedAt.toISOString()} />
    </>
  );
}

export default function DashboardPage() {
  return (
    <div className="flex flex-col gap-8">
      <Suspense fallback={<GreetingFallback />}>
        <Greeting />
      </Suspense>

      <section aria-labelledby="your-courses-title" className="flex flex-col gap-3">
        <h2 id="your-courses-title" className="text-lg font-semibold text-foreground">
          Your courses
        </h2>
        <Suspense fallback={<ListFallback />}>
          <YourCoursesSection />
        </Suspense>
      </section>

      <Suspense fallback={<ListFallback />}>
        <ActivitySections />
      </Suspense>
    </div>
  );
}
