import {
  ChevronRight,
  Flag,
  LibraryBig,
  ListChecks,
  ScrollText,
  UsersRound,
  type LucideIcon,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AccessDenied } from "@/components/feedback/access-denied";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { can, type Permission } from "@/domain/permissions";
import { pluralize } from "@/lib/format";
import { requireViewer } from "@/server/auth/session";
import { services } from "@/server/container";

export const metadata: Metadata = { title: "Admin & moderation" };

const AREAS: {
  id: string;
  title: string;
  description: string;
  permission: Permission;
  href: string;
  icon: LucideIcon;
}[] = [
  {
    id: "moderation",
    title: "Moderation queue",
    description:
      "Review reported notes, questions, answers and replies, then hide, restore or dismiss.",
    permission: "moderation:review",
    href: "/admin/moderation",
    icon: Flag,
  },
  {
    id: "faq",
    title: "Curated FAQs",
    description:
      "Add and edit recurring questions from each course's Q&A tab, or promote a discussion.",
    permission: "faq:manage",
    href: "/courses",
    icon: ListChecks,
  },
  {
    id: "users",
    title: "Users & roles",
    description:
      "Find accounts, grant or revoke moderator access, suspend accounts and correct names.",
    permission: "roles:manage",
    href: "/admin/users",
    icon: UsersRound,
  },
  {
    id: "catalog",
    title: "Course catalog",
    description: "Semester dates and weeks, course offerings, professors and course overviews.",
    permission: "catalog:manage",
    href: "/admin/catalog",
    icon: LibraryBig,
  },
  {
    id: "audit",
    title: "Audit log",
    description: "Every moderation and admin action, who took it and why.",
    permission: "audit:read",
    href: "/admin/audit",
    icon: ScrollText,
  },
];

async function AdminOverview() {
  const viewer = await requireViewer();
  if (!can(viewer.role, "moderation:review")) return <AccessDenied />;
  const { moderation } = await services();
  const openReports = await moderation.countOpenReports(viewer);
  const areas = AREAS.filter((area) => can(viewer.role, area.permission));

  return (
    <ul className="grid gap-4 sm:grid-cols-2">
      {areas.map(({ id, title, description, href, icon: Icon }) => (
        <li key={id}>
          <Link
            href={href}
            className="group flex h-full flex-col gap-3 rounded-xl border bg-card p-5 shadow-sm transition-colors outline-none hover:border-primary/60 focus-visible:ring-[3px] focus-visible:ring-ring/50"
          >
            <span className="flex items-center justify-between gap-3">
              <span className="flex size-10 items-center justify-center rounded-lg bg-accent text-brand-ink">
                <Icon className="size-5" aria-hidden />
              </span>
              {id === "moderation" && openReports ? (
                <Badge>{pluralize(openReports, "open report")}</Badge>
              ) : null}
            </span>
            <span className="flex items-center gap-1 text-base font-semibold text-foreground">
              <h2>{title}</h2>
              <ChevronRight
                className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5"
                aria-hidden
              />
            </span>
            <span className="text-sm text-muted-foreground">{description}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export default function AdminPage() {
  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title="Admin & moderation"
        description="Tools for keeping FENSpace accurate, fair and safe. Every action is checked on the server and written to the audit log."
      />
      <Suspense fallback={<Skeleton className="h-48 w-full rounded-xl" />}>
        <AdminOverview />
      </Suspense>
    </div>
  );
}
