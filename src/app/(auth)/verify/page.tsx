import { LinkIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AuthCard } from "@/components/auth/auth-card";
import { FormSkeleton } from "@/components/forms/form-skeleton";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { VerifyForm } from "@/features/auth/verify-form";
import { firstParam, type SearchParams } from "@/lib/search-params";
import { services } from "@/server/container";

export const metadata: Metadata = { title: "Confirm sign-in", robots: { index: false } };

async function VerifySection({ searchParams }: { searchParams: SearchParams }) {
  const token = firstParam((await searchParams).token) ?? "";
  const { auth } = await services();

  if ((await auth.checkSignInLink(token)) === "invalid") {
    return (
      <Alert variant="destructive">
        <LinkIcon aria-hidden />
        <AlertTitle>This link is invalid, has expired or was already used.</AlertTitle>
        <AlertDescription>
          <Link href="/login">Request a new sign-in link</Link>
        </AlertDescription>
      </Alert>
    );
  }
  return <VerifyForm token={token} />;
}

export default function VerifyPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <AuthCard
      title="Confirm sign-in"
      description="Continue to finish signing in. This extra step stops email security scanners from using up your one-time link."
    >
      <Suspense fallback={<FormSkeleton fields={0} />}>
        <VerifySection searchParams={searchParams} />
      </Suspense>
    </AuthCard>
  );
}
