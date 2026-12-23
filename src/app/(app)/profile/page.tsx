import { BookMarked, LockKeyhole } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type * as React from "react";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ROLE_LABELS } from "@/domain/identity";
import { profileHref } from "@/domain/profiles";
import { SignOutButton } from "@/features/auth/sign-out-button";
import { FollowButton } from "@/features/courses/follow-button";
import { ProfileContributions, ProfileSummary } from "@/features/profile/profile-content";
import { ProfileForm } from "@/features/profile/profile-form";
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
  const { profiles, catalog } = await services();
  const [profile, programGroups] = await Promise.all([
    profiles.getOwnProfile(viewer),
    catalog.listProgramGroups(),
  ]);
  if (!profile) return null;

  return (
    <div className="flex flex-col gap-8">
      <ProfileSummary profile={profile} />
      <p className="-mt-4 text-sm">
        <Link
          href={profileHref(profile.publicId)}
          className="font-medium text-primary-strong underline-offset-4 hover:underline"
        >
          See your public profile
        </Link>{" "}
        <span className="text-muted-foreground">(what other students see)</span>
      </p>

      <Card>
        <CardHeader>
          <CardTitle className="text-base font-semibold">
            <h2>Edit your profile</h2>
          </CardTitle>
          <CardDescription>
            Your display name is{" "}
            <span className="font-medium text-foreground">{profile.displayName}</span>. To correct
            it, ask an administrator: names can&apos;t be changed here, so nobody can pose as
            someone else.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ProfileForm
            programGroups={programGroups}
            programId={profile.programId}
            yearOfStudy={profile.yearOfStudy}
          />
        </CardContent>
      </Card>

      <section aria-labelledby="followed-title" className="flex flex-col gap-3">
        <h2
          id="followed-title"
          className="flex items-center gap-2 text-lg font-semibold text-foreground"
        >
          <BookMarked className="size-5 text-primary-strong" aria-hidden />
          Courses you follow
        </h2>
        {profile.followedCourses.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            You don&apos;t follow any courses yet.{" "}
            <Link
              href={`/courses?program=${encodeURIComponent(profile.programId)}`}
              className="font-medium text-primary-strong underline-offset-4 hover:underline"
            >
              Find your courses
            </Link>
          </p>
        ) : (
          <ul className="divide-y rounded-xl border bg-card shadow-sm">
            {profile.followedCourses.map((course) => (
              <li key={course.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                <Link
                  href={`/courses/${encodeURIComponent(course.id)}/notes`}
                  className="min-w-0 underline-offset-4 hover:underline"
                >
                  <span className="font-semibold text-primary-strong">{course.code}</span>{" "}
                  <span className="text-foreground">{course.title}</span>
                </Link>
                <FollowButton
                  courseId={course.id}
                  courseName={`${course.code} ${course.title}`}
                  following
                />
              </li>
            ))}
          </ul>
        )}
      </section>

      <ProfileContributions profile={profile} />

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base font-semibold">
            <LockKeyhole className="size-4 text-muted-foreground" aria-hidden />
            <h2>Private</h2>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="grid gap-5 sm:grid-cols-2">
            <Detail label="Email">{viewer.email}</Detail>
            <Detail label="Role">
              <Badge variant="secondary">{ROLE_LABELS[viewer.role]}</Badge>
            </Detail>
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
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-8">
      <PageHeader
        title="Your profile"
        description="Your details, the courses you follow and what you've shared."
      />
      <Suspense fallback={<Skeleton className="h-64 w-full rounded-xl" />}>
        <ProfileDetails />
      </Suspense>
    </div>
  );
}
