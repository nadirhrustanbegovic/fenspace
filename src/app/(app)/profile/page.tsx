import { LockKeyhole } from "lucide-react";
import type { Metadata } from "next";
import type * as React from "react";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ROLE_LABELS, yearOfStudyLabel } from "@/domain/identity";
import { SignOutButton } from "@/features/auth/sign-out-button";
import { requireViewer } from "@/server/auth/session";
import { services } from "@/server/container";

export const metadata: Metadata = { title: "Your profile" };

function Detail({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="font-medium text-foreground">{children}</dd>
    </div>
  );
}

async function ProfileDetails() {
  const viewer = await requireViewer();
  const { catalog } = await services();
  const programName = (await catalog.getProgramName(viewer.programId)) ?? "Unknown program";

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader>
          <CardTitle className="text-base font-semibold">Public profile</CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="grid gap-5 sm:grid-cols-2">
            <Detail label="Display name">{viewer.displayName}</Detail>
            <Detail label="Study program">{programName}</Detail>
            <Detail label="Year of study">
              {yearOfStudyLabel(viewer.yearOfStudy) ?? "Not shared"}
            </Detail>
            <Detail label="Role">
              <Badge variant="secondary">{ROLE_LABELS[viewer.role]}</Badge>
            </Detail>
          </dl>
        </CardContent>
        <CardFooter className="text-sm text-muted-foreground">
          Editing your profile and following courses arrive in a later milestone.
        </CardFooter>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base font-semibold">
            <LockKeyhole className="size-4 text-muted-foreground" aria-hidden />
            Private
          </CardTitle>
        </CardHeader>
        <CardContent>
          <dl>
            <Detail label="Email">{viewer.email}</Detail>
          </dl>
          <p className="mt-2 text-sm text-muted-foreground">
            Only you can see this. Other students never see your email address.
          </p>
        </CardContent>
      </Card>

      <div>
        <SignOutButton />
      </div>
    </div>
  );
}

export default function ProfilePage() {
  return (
    <div className="flex flex-col gap-8">
      <PageHeader title="Your profile" description="How other students see you on FENSpace." />
      <Suspense fallback={<Skeleton className="h-64 w-full rounded-xl" />}>
        <ProfileDetails />
      </Suspense>
    </div>
  );
}
