import { CircleCheck, EyeOff, Flag } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AccessDenied } from "@/components/feedback/access-denied";
import { EmptyState } from "@/components/feedback/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { BackLink } from "@/features/admin/back-link";
import { ContentPreviewCard } from "@/features/moderation/content-preview";
import { ModerateButton } from "@/features/moderation/moderate-button";
import { formatDate, pluralize } from "@/lib/format";
import { firstParam, type SearchParams } from "@/lib/search-params";
import { cn } from "@/lib/utils";
import { requireViewer } from "@/server/auth/session";
import { services } from "@/server/container";
import type { ModerationQueue } from "@/server/services/moderation-service";

export const metadata: Metadata = { title: "Moderation queue" };

const TABS = [
  { id: "open", label: "Open reports" },
  { id: "hidden", label: "Hidden content" },
  { id: "closed", label: "Closed reports" },
] as const;
type TabId = (typeof TABS)[number]["id"];

function Tabs({ active, queue }: { active: TabId; queue: ModerationQueue }) {
  const counts: Record<TabId, number | null> = {
    open: queue.openReportCount,
    hidden: queue.hidden.length,
    closed: null,
  };
  return (
    <nav aria-label="Moderation lists" className="flex gap-1 overflow-x-auto border-b">
      {TABS.map((tab) => (
        <Link
          key={tab.id}
          href={`/admin/moderation?tab=${tab.id}`}
          aria-current={tab.id === active ? "page" : undefined}
          className={cn(
            "-mb-px flex shrink-0 items-center gap-2 border-b-2 px-3 py-2 text-sm font-medium",
            tab.id === active
              ? "border-primary text-foreground"
              : "border-transparent text-muted-foreground hover:text-foreground",
          )}
        >
          {tab.label}
          {counts[tab.id] ? (
            <span className="rounded-full bg-muted px-1.5 text-xs tabular-nums">
              {counts[tab.id]}
            </span>
          ) : null}
        </Link>
      ))}
    </nav>
  );
}

function subjectOf(preview: { typeLabel: string; authorName: string }) {
  return `this ${preview.typeLabel.toLowerCase()} by ${preview.authorName}`;
}

function OpenList({ queue }: { queue: ModerationQueue }) {
  if (queue.open.length === 0) {
    return (
      <EmptyState
        icon={CircleCheck}
        title="No open reports"
        description="When students report a note, question, answer or reply, it shows up here."
      />
    );
  }
  return (
    <ul className="flex flex-col gap-4" aria-label="Open reports">
      {queue.open.map((item) => (
        <li key={item.key} className="flex flex-col gap-4 rounded-xl border bg-card p-4 shadow-sm">
          <ContentPreviewCard preview={item.preview} />
          <div className="flex flex-col gap-2 border-t pt-3">
            <p className="flex items-center gap-2 text-sm font-medium text-foreground">
              <Flag className="size-4 text-destructive" aria-hidden />
              {pluralize(item.reports.length, "report")}
            </p>
            <ul className="flex flex-col gap-2">
              {item.reports.map((report) => (
                <li key={report.id} className="text-sm">
                  <span className="font-medium text-foreground">{report.reasonLabel}</span>
                  <span className="text-muted-foreground">
                    {" "}
                    ·{" "}
                    <time dateTime={report.createdAt.toISOString()}>
                      {formatDate(report.createdAt)}
                    </time>
                  </span>
                  {report.details ? (
                    <p className="mt-0.5 break-words text-muted-foreground">“{report.details}”</p>
                  ) : null}
                </li>
              ))}
            </ul>
          </div>
          <div className="flex flex-wrap gap-2">
            {item.preview.visibility === "visible" ? (
              <ModerateButton
                kind="hide"
                targetType={item.preview.targetType}
                targetId={item.preview.targetId}
                subject={subjectOf(item.preview)}
                from="queue"
              />
            ) : null}
            <ModerateButton
              kind="dismiss"
              targetType={item.preview.targetType}
              targetId={item.preview.targetId}
              subject={subjectOf(item.preview)}
              from="queue"
            />
          </div>
        </li>
      ))}
    </ul>
  );
}

function HiddenList({ queue }: { queue: ModerationQueue }) {
  if (queue.hidden.length === 0) {
    return (
      <EmptyState
        icon={EyeOff}
        title="Nothing is hidden"
        description="Content a moderator hides shows up here, so it can be restored."
      />
    );
  }
  return (
    <ul className="flex flex-col gap-4" aria-label="Hidden content">
      {queue.hidden.map((item) => (
        <li key={item.key} className="flex flex-col gap-4 rounded-xl border bg-card p-4 shadow-sm">
          <ContentPreviewCard preview={item.preview} />
          <p className="border-t pt-3 text-sm text-muted-foreground">
            Hidden{item.hiddenByName ? ` by ${item.hiddenByName}` : ""} on{" "}
            <time dateTime={item.hiddenAt.toISOString()}>{formatDate(item.hiddenAt)}</time>
            {item.reason ? (
              <>
                : <span className="text-foreground">{item.reason}</span>
              </>
            ) : null}
          </p>
          <div>
            <ModerateButton
              kind="restore"
              targetType={item.preview.targetType}
              targetId={item.preview.targetId}
              subject={subjectOf(item.preview)}
              from="queue"
            />
          </div>
        </li>
      ))}
    </ul>
  );
}

function ClosedList({ queue }: { queue: ModerationQueue }) {
  if (queue.closed.length === 0) {
    return (
      <EmptyState
        icon={Flag}
        title="No closed reports yet"
        description="Reports that were resolved (the content was hidden) or dismissed show up here."
      />
    );
  }
  return (
    <ul className="divide-y rounded-xl border bg-card shadow-sm" aria-label="Closed reports">
      {queue.closed.map((report) => (
        <li key={report.id} className="flex flex-col gap-1 p-4">
          <p className="flex flex-wrap items-center gap-2 text-sm">
            <Badge variant={report.status === "resolved" ? "default" : "secondary"}>
              {report.status === "resolved" ? "Resolved, hidden" : "Dismissed"}
            </Badge>
            <span className="font-medium text-foreground">{report.reasonLabel}</span>
            {report.preview ? (
              <span className="text-muted-foreground">
                · {report.preview.typeLabel} in {report.preview.courseCode}
              </span>
            ) : null}
          </p>
          {report.preview ? (
            <p className="text-sm break-words text-foreground">{report.preview.title}</p>
          ) : null}
          {report.details ? (
            <p className="text-sm break-words text-muted-foreground">“{report.details}”</p>
          ) : null}
          <p className="text-xs text-muted-foreground">
            {report.resolvedByName ? `By ${report.resolvedByName}` : "Closed"}
            {report.resolvedAt ? (
              <>
                {" "}
                on{" "}
                <time dateTime={report.resolvedAt.toISOString()}>
                  {formatDate(report.resolvedAt)}
                </time>
              </>
            ) : null}
          </p>
        </li>
      ))}
    </ul>
  );
}

async function Queue({ searchParams }: { searchParams: SearchParams }) {
  const viewer = await requireViewer();
  const { moderation } = await services();
  const queue = await moderation.getQueue(viewer);
  if (!queue) return <AccessDenied />;
  const requested = firstParam((await searchParams).tab);
  const tab: TabId = TABS.some((item) => item.id === requested) ? (requested as TabId) : "open";

  return (
    <div className="flex flex-col gap-6">
      <Tabs active={tab} queue={queue} />
      {tab === "open" ? <OpenList queue={queue} /> : null}
      {tab === "hidden" ? <HiddenList queue={queue} /> : null}
      {tab === "closed" ? <ClosedList queue={queue} /> : null}
    </div>
  );
}

export default function ModerationPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <div className="flex flex-col gap-6">
      <BackLink href="/admin">Admin & moderation</BackLink>
      <PageHeader
        title="Moderation queue"
        description="Reports are confidential: moderators don't see who sent them. Every action needs a reason, which goes to the audit log."
      />
      <Suspense fallback={<Skeleton className="h-64 w-full rounded-xl" />}>
        <Queue searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
