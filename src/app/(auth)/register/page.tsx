import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AuthCard } from "@/components/auth/auth-card";
import { FormSkeleton } from "@/components/forms/form-skeleton";
import { RegisterForm } from "@/features/auth/register-form";
import { services } from "@/server/container";

export const metadata: Metadata = { title: "Create your account" };

async function RegisterSection() {
  const { catalog, config } = await services();
  const programGroups = await catalog.listProgramGroups();
  return (
    <RegisterForm programGroups={programGroups} emailDomain={config.allowedEmailDomains[0] ?? ""} />
  );
}

export default function RegisterPage() {
  return (
    <AuthCard
      title="Create your FENSpace account"
      description="Open to all IUS students. We'll email you a link to confirm your student address; no password needed."
      footer={
        <>
          Already have an account?{" "}
          <Link
            href="/login"
            className="font-medium text-primary-strong underline-offset-4 hover:underline"
          >
            Log in
          </Link>
        </>
      }
    >
      <Suspense fallback={<FormSkeleton fields={4} />}>
        <RegisterSection />
      </Suspense>
    </AuthCard>
  );
}
