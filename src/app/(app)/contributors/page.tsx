import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { parseLeaderboardPeriod } from "@/domain/contributors";
import { Leaderboard, PeriodSwitch } from "@/features/contributors/leaderboard";
import { pluralize } from "@/lib/format";
import { firstParam, type SearchParams } from "@/lib/search-params";
import { requireViewer } from "@/server/auth/session";
import { services } from "@/server/container";

export const metadata: Metadata = { title: "Top Contributors" };

async function Contributors({ searchParams }: { searchParams: SearchParams }) {
  const viewer = await requireViewer();
  const period = parseLeaderboardPeriod(firstParam((await searchParams).period));
  const { contributors } = await services();
  const board = await contributors.getLeaderboard(viewer, period);
  const scope = period === "all" ? "All time" : (board.periodLabel ?? "This semester");

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-muted-foreground">
          {scope} · {pluralize(board.contributorCount, "contributor")}
        </p>
        <PeriodSwitch period={period} />
      </div>
      <Leaderboard board={board} />
    </div>
  );
}

function ContributorsFallback() {
  return (
    <div className="flex flex-col gap-6" aria-hidden="true">
      <div className="flex justify-between">
        <Skeleton className="h-5 w-48" />
        <Skeleton className="h-10 w-52 rounded-lg" />
      </div>
      <Skeleton className="h-12 w-full rounded-xl" />
      <div className="grid gap-4 sm:grid-cols-3">
        {[0, 1, 2].map((index) => (
          <Skeleton key={index} className="h-64 rounded-2xl" />
        ))}
      </div>
      <Skeleton className="h-80 w-full rounded-xl" />
    </div>
  );
}

export default function ContributorsPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title="Top Contributors"
        description="The students who help others most: shared notes, answers, and the upvotes they earn."
      />
      <Suspense fallback={<ContributorsFallback />}>
        <Contributors searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
