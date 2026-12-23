import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { ProfileContributions, ProfileSummary } from "@/features/profile/profile-content";
import { requireViewer } from "@/server/auth/session";
import { services } from "@/server/container";

export const metadata: Metadata = { title: "Student profile" };

type Params = Promise<{ publicId: string }>;

async function PublicProfile({ params }: { params: Params }) {
  const viewer = await requireViewer();
  const { publicId } = await params;
  const { profiles } = await services();
  const profile = await profiles.getPublicProfile(viewer, publicId);
  if (!profile) notFound();

  return (
    <div className="flex flex-col gap-8">
      <h1 className="sr-only">{profile.displayName}</h1>
      <ProfileSummary profile={profile} />
      {profile.isViewer ? (
        <p className="text-sm text-muted-foreground">
          This is how other students see your profile.{" "}
          <Link
            href="/profile"
            className="font-medium text-primary-strong underline-offset-4 hover:underline"
          >
            Edit your profile
          </Link>
        </p>
      ) : null}
      <ProfileContributions profile={profile} />
    </div>
  );
}

export default function PublicProfilePage({ params }: { params: Params }) {
  return (
    <div className="mx-auto w-full max-w-3xl">
      <Suspense
        fallback={
          <div className="flex flex-col gap-4" aria-hidden="true">
            <Skeleton className="h-20 w-full rounded-xl" />
            <Skeleton className="h-40 w-full rounded-xl" />
          </div>
        }
      >
        <PublicProfile params={params} />
      </Suspense>
    </div>
  );
}
