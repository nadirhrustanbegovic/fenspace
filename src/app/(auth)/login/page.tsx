import { UserRoundCheck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AuthCard } from "@/components/auth/auth-card";
import { FormSkeleton } from "@/components/forms/form-skeleton";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { DevSignInPanel } from "@/features/auth/dev-sign-in-panel";
import { LoginForm, type LoginNotice } from "@/features/auth/login-form";
import { firstParam, type SearchParams } from "@/lib/search-params";
import { getViewer } from "@/server/auth/session";
import { services } from "@/server/container";

export const metadata: Metadata = { title: "Log in" };

async function LoginSection({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const notice: LoginNotice =
    firstParam(params.signedOut) === "1"
      ? "signed-out"
      : firstParam(params.reason) === "expired"
        ? "expired"
        : null;
  const [{ config }, viewer] = await Promise.all([services(), getViewer()]);

  return (
    <div className="flex flex-col gap-5">
      {viewer ? (
        <Alert>
          <UserRoundCheck aria-hidden />
          <AlertTitle>You&apos;re already signed in as {viewer.displayName}.</AlertTitle>
          <AlertDescription>
            <Link href="/dashboard">Go to your dashboard</Link>
          </AlertDescription>
        </Alert>
      ) : null}
      <LoginForm
        next={firstParam(params.next)}
        notice={notice}
        emailDomain={config.allowedEmailDomains[0] ?? ""}
      />
    </div>
  );
}

export default function LoginPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <div className="flex flex-col gap-6">
      <AuthCard
        title="Log in to FENSpace"
        description="Enter your IUS student email and we'll send you a secure sign-in link. No password needed."
        footer={
          <>
            New to FENSpace?{" "}
            <Link
              href="/register"
              className="font-medium text-primary-strong underline-offset-4 hover:underline"
            >
              Create an account
            </Link>
          </>
        }
      >
        <Suspense fallback={<FormSkeleton fields={1} />}>
          <LoginSection searchParams={searchParams} />
        </Suspense>
      </AuthCard>
      <Suspense fallback={null}>
        <DevSignInPanel />
      </Suspense>
    </div>
  );
}
