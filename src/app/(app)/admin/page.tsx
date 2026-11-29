import { Flag, LibraryBig, ListChecks, UsersRound, type LucideIcon } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";
import { AccessDenied } from "@/components/feedback/access-denied";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { can, type Permission } from "@/domain/permissions";
import { requireViewer } from "@/server/auth/session";

export const metadata: Metadata = { title: "Admin & moderation" };

const AREAS: {
  title: string;
  description: string;
  permission: Permission;
  milestone: string;
  icon: LucideIcon;
}[] = [
  {
    title: "Moderation queue",
    description: "Review reported notes, answers and discussions, then hide or restore content.",
    permission: "moderation:review",
    milestone: "milestone 4",
    icon: Flag,
  },
  {
    title: "Curated FAQs",
    description: "Create and maintain recurring questions for each course.",
    permission: "faq:manage",
    milestone: "milestone 3",
    icon: ListChecks,
  },
  {
    title: "Course catalog",
    description: "Courses, instructors, academic periods, offerings and teaching weeks.",
    permission: "catalog:manage",
    milestone: "milestone 4",
    icon: LibraryBig,
  },
  {
    title: "Roles",
    description: "Grant or revoke moderator access. Nobody can change their own role.",
    permission: "roles:manage",
    milestone: "milestone 4",
    icon: UsersRound,
  },
];

async function AdminOverview() {
  const viewer = await requireViewer();
  if (!can(viewer.role, "moderation:review")) return <AccessDenied />;
  const areas = AREAS.filter((area) => can(viewer.role, area.permission));

  return (
    <ul className="grid gap-4 sm:grid-cols-2">
      {areas.map(({ title, description, milestone, icon: Icon }) => (
        <li key={title}>
          <Card className="h-full">
            <CardHeader className="gap-3">
              <span className="flex size-10 items-center justify-center rounded-lg bg-accent text-brand-navy">
                <Icon className="size-5" aria-hidden />
              </span>
              <CardTitle className="font-semibold">
                <h2>{title}</h2>
              </CardTitle>
              <CardDescription>{description}</CardDescription>
              <Badge variant="secondary">Planned for {milestone}</Badge>
            </CardHeader>
          </Card>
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
        description="Tools for keeping FENSpace accurate, fair and safe. Access is checked on the server."
      />
      <Suspense fallback={<Skeleton className="h-48 w-full rounded-xl" />}>
        <AdminOverview />
      </Suspense>
    </div>
  );
}
