import { ScrollText } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AccessDenied } from "@/components/feedback/access-denied";
import { EmptyState } from "@/components/feedback/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { BackLink } from "@/features/admin/back-link";
import { formatDateTime, pluralize } from "@/lib/format";
import { firstParam, type SearchParams } from "@/lib/search-params";
import { requireViewer } from "@/server/auth/session";
import { services } from "@/server/container";

export const metadata: Metadata = { title: "Audit log" };

async function Entries({ searchParams }: { searchParams: SearchParams }) {
  const viewer = await requireViewer();
  const page = Number(firstParam((await searchParams).page) ?? "1");
  const { admin } = await services();
  const audit = await admin.listAudit(viewer, page);
  if (!audit) return <AccessDenied description="This area is limited to administrators." />;
  if (audit.total === 0) {
    return (
      <EmptyState
        icon={ScrollText}
        title="No actions yet"
        description="Moderation and admin actions are listed here."
      />
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">
        {pluralize(audit.total, "action")}, newest first
      </p>
      <ol className="divide-y rounded-xl border bg-card shadow-sm" aria-label="Audit log">
        {audit.entries.map((entry) => (
          <li key={entry.id} className="flex flex-col gap-1 p-4">
            <p className="flex flex-wrap items-baseline gap-x-2 text-sm">
              <span className="font-medium text-foreground">{entry.actionLabel}</span>
              <span className="break-all text-muted-foreground">{entry.targetLabel}</span>
            </p>
            {entry.reason ? (
              <p className="text-sm break-words text-foreground">“{entry.reason}”</p>
            ) : null}
            {entry.details ? (
              <p className="text-xs break-words text-muted-foreground">{entry.details}</p>
            ) : null}
            <p className="text-xs text-muted-foreground">
              {entry.actorName} ·{" "}
              <time dateTime={entry.createdAt.toISOString()}>
                {formatDateTime(entry.createdAt)}
              </time>
            </p>
          </li>
        ))}
      </ol>
      {audit.pageCount > 1 ? (
        <nav aria-label="Audit log pages" className="flex items-center justify-between gap-3">
          {audit.page > 1 ? (
            <Button asChild variant="outline">
              <Link href={`/admin/audit?page=${audit.page - 1}`}>Newer</Link>
            </Button>
          ) : (
            <span />
          )}
          <span className="text-sm text-muted-foreground">
            Page {audit.page} of {audit.pageCount}
          </span>
          {audit.page < audit.pageCount ? (
            <Button asChild variant="outline">
              <Link href={`/admin/audit?page=${audit.page + 1}`}>Older</Link>
            </Button>
          ) : (
            <span />
          )}
        </nav>
      ) : null}
    </div>
  );
}

export default function AuditPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <BackLink href="/admin">Admin & moderation</BackLink>
      <PageHeader
        title="Audit log"
        description="Every moderation and admin action. Entries can't be edited or deleted."
      />
      <Suspense fallback={<Skeleton className="h-64 w-full rounded-xl" />}>
        <Entries searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
